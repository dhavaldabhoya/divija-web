(function () {
    'use strict';

    var wp = window.wishlistPlus || {};

    function t(path, vars) {
        if (wp.t) return wp.t(path, vars);
        return path;
    }

    var customerId = wp.customerID;
    var isLoggedIn = customerId !== null && customerId !== undefined && customerId !== '';
    var isGuest = !isLoggedIn;
    var guestWishlistEnabled = !!(wp.settings && wp.settings.guest_wishlist);
    var guestEmailCaptureEnabled = guestWishlistEnabled && !!(wp.settings && wp.settings.guest_email_capture);
    var guestEmailRepeatUntilSaved = guestEmailCaptureEnabled && !!(wp.settings && wp.settings.guest_email_repeat_until_saved);
    var multipleWishlistsEnabled = isLoggedIn && !!(wp.settings && wp.settings.multiple_wishlists);
    var guestUUID = guestWishlistEnabled ? localStorage.getItem('wl_guest_uuid') : null;
    var headerCountValue = null;

    // =========================================================================
    // API Handler
    // =========================================================================

    if (typeof window.apiHandlerWishlist === 'undefined') {
        window.apiHandlerWishlist = async function (endpoint, options) {
            options = options || {};
            var url = '/apps/wishlist' + endpoint;
            try {
                var response = await fetch(url, {
                    method: options.method || 'GET',
                    headers: Object.assign({ 'Content-Type': 'application/json' }, options.headers || {}),
                    body: options.body || undefined
                });
                if (!response.ok) {
                    var body = {};
                    try {
                        body = await response.json();
                    } catch (parseErr) {}
                    var err = new Error(body.message || ('HTTP error! Status: ' + response.status));
                    err.status = response.status;
                    err.code = body.code;
                    err.body = body;
                    throw err;
                }
                return await response.json();
            } catch (error) {
                console.error('API request failed:', error);
                throw error;
            }
        };
    }

    // =========================================================================
    // Shared Helpers (exposed on window.wlHelpers for wishlist-collection.js)
    // =========================================================================

    // Sent on every request so the backend can record the storefront language the
    // customer was browsing in; reminder emails are then sent in that language.
    var storeLocale = wp.storeLocale || null;

    function getIdentityPayload() {
        var payload = isLoggedIn ? { customer_id: customerId } : {};
        if (isGuest && guestUUID) {
            payload.guest_uuid = guestUUID;
        }
        if (storeLocale) {
            payload.locale = storeLocale;
        }
        return payload;
    }

    function handleGuestResponse(data) {
        if (isGuest && data && data.guest_uuid) {
            guestUUID = data.guest_uuid;
            localStorage.setItem('wl_guest_uuid', guestUUID);
        }
    }

    // =========================================================================
    // Icon SVGs
    // =========================================================================

    var iconSetting = (wp.settings && wp.settings.wishlist_icon) || 'heart';

    var ICON_SVGS = {
        heart: '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>',
        star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
        bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
        thumbs_up: '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>',
        bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><line x1="3" x2="21" y1="6" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>',
        book: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>'
    };

    function getIconSVG(size) {
        size = size || 18;
        var paths = ICON_SVGS[iconSetting] || ICON_SVGS.heart;
        return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' + paths + '</svg>';
    }

    // =========================================================================
    // Utility Functions
    // =========================================================================

    function getQueryParam(name) {
        var regex = new RegExp('[?&]' + name.replace(/[\[\]]/g, '\\$&') + '(=([^&#]*)|&|#|$)');
        var results = regex.exec(window.location.href);
        if (!results) return null;
        if (!results[2]) return '';
        return decodeURIComponent(results[2].replace(/\+/g, ' '));
    }

    // =========================================================================
    // Toast Notifications
    // =========================================================================

    var toastStyleInjected = false;

    function isLimitError(err) {
        return err && (err.code === 'wishlist_limit_reached' || err.code === 'plan_required');
    }

    function toastLimitOrFailed(err, fallbackKey) {
        showToast(t(isLimitError(err) ? 'extension.toast.limit_reached' : (fallbackKey || 'extension.toast.failed')));
    }

    function suppressAddedToast() {
        var live = window.wishlistPlus || wp;
        return !!(live && live.suppressAddedToast);
    }

    function storeRoot() {
        var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
        if (root.charAt(root.length - 1) !== '/') root += '/';
        return root;
    }

    function storePath(path) {
        return storeRoot() + String(path || '').replace(/^\//, '');
    }

    function imageUrlFrom(value) {
        if (!value) return null;
        if (typeof value === 'string') return value;
        if (typeof value === 'object') {
            if (typeof value.src === 'string' && value.src) return value.src;
            if (typeof value.url === 'string' && value.url) return value.url;
            if (value.preview_image) return imageUrlFrom(value.preview_image);
        }
        return null;
    }

    function imageFromProductRecord(record, variantId) {
        if (!record) return null;
        var variants = record.variants || [];
        if (variantId != null) {
            for (var i = 0; i < variants.length; i++) {
                if (String(variants[i].id) === String(variantId)) {
                    var variantImage = imageUrlFrom(variants[i].featured_image) || imageUrlFrom(variants[i].featured_media);
                    if (variantImage) return variantImage;
                    break;
                }
            }
        }
        return imageUrlFrom(record.featured_image) || imageUrlFrom(record.featured_media) || imageUrlFrom(record.image);
    }

    function productCardRoot(btn) {
        if (!btn || !btn.closest) return null;
        return btn.closest('.card-wrapper, .product-card, .card, .grid-product, .product-item, .grid__item, product-card') || btn.parentElement;
    }

    function imageFromButton(btn) {
        var root = productCardRoot(btn);
        if (!root || root === document.body || root === document.documentElement) return null;
        var img = root.querySelector('img');
        if (!img) return null;
        var src = img.currentSrc || img.getAttribute('src') || '';
        if (!src || src.indexOf('data:') === 0) return null;
        return src;
    }

    function titleFromButton(btn) {
        var root = productCardRoot(btn);
        if (!root || root === document.body || root === document.documentElement) return null;
        var heading = root.querySelector('.card__heading, .product-card__title, .product-item__title, .card-information__text');
        var text = heading && heading.textContent ? heading.textContent.replace(/\s+/g, ' ').trim() : '';
        if (text) return text;
        var img = root.querySelector('img');
        return img && img.alt ? img.alt.trim() : null;
    }

    function snapshotFromProduct(input) {
        input = input || {};
        var productId = input.productId != null ? input.productId : input.id;
        var variantId = input.variantId != null ? input.variantId : input.variant_id;
        var handle = input.handle || input.productHandle || '';
        var title = input.title || null;
        var image = imageUrlFrom(input.image) || imageUrlFrom(input.featured_image);
        var record = input.productJson || null;

        if (!record) {
            var wlProduct = (window.wishlistPlus && window.wishlistPlus.wlProduct) || wp.wlProduct;
            if (wlProduct && productId != null && String(wlProduct.id) === String(productId)) {
                record = wlProduct;
            }
        }

        if (record) {
            if (!title) title = record.title || null;
            if (!handle) handle = record.handle || '';
            if (!image) image = imageFromProductRecord(record, variantId);
        }

        if (!image && input.btn) image = imageFromButton(input.btn);
        if (!title && input.btn) title = titleFromButton(input.btn);

        productId = productId != null && productId !== '' ? parseInt(productId, 10) : null;
        if (isNaN(productId)) productId = null;
        variantId = variantId != null && variantId !== '' ? parseInt(variantId, 10) : null;
        if (isNaN(variantId)) variantId = null;

        return {
            productId: productId,
            variantId: variantId,
            handle: handle || '',
            title: title || null,
            image: image || null,
            productUrl: handle ? storePath('products/' + handle) : null,
            wishlistUrl: storePath('apps/wishlist')
        };
    }

    function notifyWishlistAdded(product, detailOverrides) {
        var snap = snapshotFromProduct(product);
        if (snap.productId == null) return null;

        var detail = Object.assign({
            success: true,
            status: 'added',
            action: 'added',
            wishlistIds: [],
            addedCount: 1
        }, snap, detailOverrides || {});
        detail.productId = snap.productId;
        detail.variantId = snap.variantId;
        detail.handle = snap.handle;
        detail.title = snap.title;
        detail.image = snap.image;
        detail.productUrl = snap.productUrl;
        detail.wishlistUrl = snap.wishlistUrl;

        try {
            document.dispatchEvent(new CustomEvent('wishlistPlus:added', {
                bubbles: true,
                detail: detail
            }));
        } catch (e) { /* ignore */ }

        return detail;
    }

    function showToast(message, viewUrl, kind) {
        if (kind === 'added' && suppressAddedToast()) return;

        if (!toastStyleInjected) {
            var style = document.createElement('style');
            style.textContent =
                '.wl-toast-container{position:fixed;bottom:24px;right:24px;z-index:999999;display:flex;flex-direction:column;gap:8px;pointer-events:none}' +
                '.wl-toast{pointer-events:auto;background:#fff;color:#333;padding:14px 20px;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,.15);display:flex;align-items:center;gap:12px;font-size:14px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;transform:translateX(120%);opacity:0;transition:transform .3s ease,opacity .3s ease}' +
                '.wl-toast.wl-toast-visible{transform:translateX(0);opacity:1}' +
                '.wl-toast-msg{white-space:normal;max-width:min(320px,80vw)}' +
                '.wl-toast-view{color:#333;text-decoration:underline;font-weight:500;white-space:nowrap;cursor:pointer}' +
                '.wl-toast-view:hover{color:#000}';
            document.head.appendChild(style);
            toastStyleInjected = true;
        }

        var container = document.querySelector('.wl-toast-container');
        if (!container) {
            container = document.createElement('div');
            container.className = 'wl-toast-container';
            document.body.appendChild(container);
        }

        var toast = document.createElement('div');
        toast.className = 'wl-toast';
        var msg = document.createElement('span');
        msg.className = 'wl-toast-msg';
        msg.textContent = message == null ? '' : String(message);
        toast.appendChild(msg);
        if (typeof viewUrl === 'string' && viewUrl.charAt(0) === '/' && viewUrl.charAt(1) !== '/') {
            var viewLink = document.createElement('a');
            viewLink.className = 'wl-toast-view';
            viewLink.href = viewUrl;
            viewLink.textContent = t('extension.toast.view');
            toast.appendChild(viewLink);
        }
        container.appendChild(toast);

        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                toast.classList.add('wl-toast-visible');
            });
        });

        setTimeout(function () {
            toast.classList.remove('wl-toast-visible');
            setTimeout(function () {
                if (toast.parentNode) toast.parentNode.removeChild(toast);
            }, 300);
        }, 3000);
    }

    // =========================================================================
    // Login Popup
    // =========================================================================

    var loginPopupCreated = false;

    function ensureLoginPopup() {
        if (loginPopupCreated || document.getElementById('wl-global-login-popup')) return;

        var styles =
            '#wl-global-login-popup{display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,.5);z-index:999999;align-items:center;justify-content:center}' +
            '#wl-global-login-popup.active{display:flex}' +
            '#wl-global-login-popup .wl-login-popup-content{background:#fff;padding:30px;border-radius:8px;max-width:400px;width:90%;text-align:center;box-shadow:0 4px 6px rgba(0,0,0,.1);position:relative}' +
            '#wl-global-login-popup .wl-login-popup-content h3{margin:0 0 15px;font-size:20px}' +
            '#wl-global-login-popup .wl-login-popup-content p{margin:0 0 20px;color:#666}' +
            '#wl-global-login-popup .wl-login-btn{display:inline-block;padding:12px 24px;background:#000;color:#fff;text-decoration:none;border-radius:4px;font-weight:600;transition:background .3s}' +
            '#wl-global-login-popup .wl-login-btn:hover{background:#333}' +
            '#wl-global-login-popup .wl-popup-close{position:absolute;top:10px;right:10px;background:none;border:none;font-size:24px;cursor:pointer;color:#666;line-height:1}' +
            '#wl-global-login-popup .wl-popup-close:hover{color:#000}';

        var styleEl = document.createElement('style');
        styleEl.textContent = styles;
        document.head.appendChild(styleEl);

        var popupEl = document.createElement('div');
        popupEl.id = 'wl-global-login-popup';
        var content = document.createElement('div');
        content.className = 'wl-login-popup-content';
        var closeBtn = document.createElement('button');
        closeBtn.className = 'wl-popup-close';
        closeBtn.setAttribute('aria-label', 'Close');
        closeBtn.textContent = '\u00d7';
        var title = document.createElement('h3');
        title.textContent = guestWishlistEnabled ? t('extension.login_popup.title_save') : t('extension.login_popup.title_required');
        var description = document.createElement('p');
        description.textContent = guestWishlistEnabled ? t('extension.login_popup.description_guest') : t('extension.login_popup.description_login');
        var loginLink = document.createElement('a');
        loginLink.href = '/account/login';
        loginLink.className = 'wl-login-btn';
        loginLink.textContent = t('extension.login_popup.button_login');
        content.appendChild(closeBtn);
        content.appendChild(title);
        content.appendChild(description);
        content.appendChild(loginLink);
        popupEl.appendChild(content);
        document.body.appendChild(popupEl);

        popupEl.querySelector('.wl-popup-close').addEventListener('click', function () {
            popupEl.classList.remove('active');
        });
        popupEl.addEventListener('click', function (e) {
            if (e.target === popupEl) popupEl.classList.remove('active');
        });

        loginPopupCreated = true;
    }

    function showLoginPopup() {
        ensureLoginPopup();
        var popup = document.getElementById('wl-global-login-popup');
        if (popup) popup.classList.add('active');
    }

    var guestEmailModalCreated = false;

    function ensureGuestEmailModal() {
        if (guestEmailModalCreated || document.getElementById('wl-guest-email-popup')) return;

        var styles =
            '#wl-guest-email-popup{display:none;position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,.5);z-index:999999;align-items:center;justify-content:center}' +
            '#wl-guest-email-popup.active{display:flex}' +
            '#wl-guest-email-popup .wl-guest-email-content{position:relative;background:#fff;padding:30px;border-radius:8px;max-width:400px;width:90%;text-align:center;box-shadow:0 4px 20px rgba(0,0,0,.15)}' +
            '#wl-guest-email-popup h3{margin:0 0 10px;font-size:20px;font-weight:600;color:var(--wl-popup-heading-color,#111827)}' +
            '#wl-guest-email-popup p{margin:0 0 20px;color:var(--wl-popup-subtitle-color,#666);font-size:14px;line-height:1.5}' +
            '#wl-guest-email-popup input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid var(--wl-popup-secondary-border,#ddd);border-radius:6px;font-size:14px;margin-bottom:8px;color:var(--wl-popup-heading-color,#111827);background:#fff}' +
            '#wl-guest-email-popup input:focus{outline:none;border-color:var(--wl-popup-primary-border,#000)}' +
            '#wl-guest-email-popup .wl-guest-email-error{color:#b91c1c;font-size:13px;min-height:18px;margin:0 0 8px}' +
            '#wl-guest-email-popup .wl-guest-email-actions{display:flex;gap:12px}' +
            '#wl-guest-email-popup .wl-guest-email-save,#wl-guest-email-popup .wl-guest-email-skip{width:calc(50% - 6px);padding:10px 16px;border-radius:6px;font-weight:600;font-size:14px;cursor:pointer}' +
            '#wl-guest-email-popup .wl-guest-email-save{background:var(--wl-popup-primary-bg,#000);color:var(--wl-popup-primary-text,#fff);border:1px solid var(--wl-popup-primary-border,#000)}' +
            '#wl-guest-email-popup .wl-guest-email-skip{background:var(--wl-popup-secondary-bg,#f5f5f5);color:var(--wl-popup-secondary-text,#333);border:1px solid var(--wl-popup-secondary-border,#ddd)}' +
            '#wl-guest-email-popup .wl-popup-close{position:absolute;top:10px;right:10px;background:none;border:none;font-size:24px;cursor:pointer;color:var(--wl-popup-subtitle-color,#666);line-height:1}';

        var styleEl = document.createElement('style');
        styleEl.textContent = styles;
        document.head.appendChild(styleEl);

        var popupEl = document.createElement('div');
        popupEl.id = 'wl-guest-email-popup';
        var content = document.createElement('div');
        content.className = 'wl-guest-email-content';
        var closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'wl-popup-close';
        closeBtn.setAttribute('aria-label', 'Close');
        closeBtn.textContent = '\u00d7';
        var title = document.createElement('h3');
        title.textContent = t('extension.guest_email.title');
        var description = document.createElement('p');
        description.textContent = t('extension.guest_email.description');
        var input = document.createElement('input');
        input.type = 'email';
        input.className = 'wl-guest-email-input';
        input.setAttribute('autocomplete', 'email');
        input.placeholder = t('extension.guest_email.placeholder');
        var error = document.createElement('p');
        error.className = 'wl-guest-email-error';
        var actions = document.createElement('div');
        actions.className = 'wl-guest-email-actions';
        var skipBtn = document.createElement('button');
        skipBtn.type = 'button';
        skipBtn.className = 'wl-guest-email-skip';
        skipBtn.textContent = t('extension.guest_email.skip');
        var saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'wl-guest-email-save';
        saveBtn.textContent = t('extension.guest_email.save');
        actions.appendChild(skipBtn);
        actions.appendChild(saveBtn);
        content.appendChild(closeBtn);
        content.appendChild(title);
        content.appendChild(description);
        content.appendChild(input);
        content.appendChild(error);
        content.appendChild(actions);
        popupEl.appendChild(content);
        document.body.appendChild(popupEl);

        function dismiss() {
            if (!guestEmailRepeatUntilSaved) {
                localStorage.setItem('wl_guest_email_dismissed', '1');
            }
            popupEl.classList.remove('active');
        }

        popupEl.querySelector('.wl-popup-close').addEventListener('click', dismiss);
        popupEl.querySelector('.wl-guest-email-skip').addEventListener('click', dismiss);
        popupEl.addEventListener('click', function (e) {
            if (e.target === popupEl) dismiss();
        });
        popupEl.querySelector('.wl-guest-email-save').addEventListener('click', function () {
            submitGuestEmail(popupEl);
        });

        guestEmailModalCreated = true;
    }

    function maybePromptGuestEmail() {
        if (!isGuest || !guestEmailCaptureEnabled || !guestUUID) return;
        if (localStorage.getItem('wl_guest_email')) return;
        if (!guestEmailRepeatUntilSaved && localStorage.getItem('wl_guest_email_dismissed') === '1') return;
        ensureGuestEmailModal();
        var popup = document.getElementById('wl-guest-email-popup');
        if (popup) popup.classList.add('active');
    }

    async function submitGuestEmail(popupEl) {
        var input = popupEl.querySelector('.wl-guest-email-input');
        var errorEl = popupEl.querySelector('.wl-guest-email-error');
        var email = (input.value || '').trim();
        errorEl.textContent = '';
        if (!email || email.indexOf('@') === -1) {
            errorEl.textContent = t('extension.guest_email.invalid');
            return;
        }
        if (!guestUUID) return;

        try {
            var data = await window.apiHandlerWishlist('/save-guest-email', {
                method: 'POST',
                body: JSON.stringify({ guest_uuid: guestUUID, email: email, locale: storeLocale })
            });
            if (data && data.success) {
                var previousUUID = guestUUID;
                handleGuestResponse(data);
                localStorage.setItem('wl_guest_email', data.email || email);
                localStorage.removeItem('wl_guest_email_dismissed');
                popupEl.classList.remove('active');
                if (data.guest_uuid && data.guest_uuid !== previousUUID) {
                    fetchHeaderWishlistCount();
                }
            } else {
                errorEl.textContent = t('extension.guest_email.failed');
            }
        } catch (err) {
            errorEl.textContent = t('extension.guest_email.failed');
        }
    }

    // =========================================================================
    // Multiple Wishlist List Picker Modal (logged-in customers only)
    // =========================================================================

    var listModalCreated = false;
    var listsCache = null;
    var listsCacheTime = 0;
    var LISTS_CACHE_TTL = 30000;

    function ensureListModal() {
        if (listModalCreated || document.getElementById('wl-list-picker-modal')) return;

        var styles =
            '#wl-list-picker-modal{display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,.5);z-index:999999;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}' +
            '#wl-list-picker-modal.active{display:flex}' +
            '#wl-list-picker-modal .wl-list-modal-content{background:#fff;border-radius:10px;max-width:420px;width:100%;max-height:80vh;display:flex;flex-direction:column;box-shadow:0 8px 30px rgba(0,0,0,.18);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}' +
            '#wl-list-picker-modal .wl-list-modal-header{display:flex;align-items:center;justify-content:space-between;padding:18px 20px 12px;border-bottom:1px solid #eee}' +
            '#wl-list-picker-modal .wl-list-modal-header h3{margin:0;font-size:18px;font-weight:600;color:#1a1a1a}' +
            '#wl-list-picker-modal .wl-list-modal-close{background:none;border:none;font-size:24px;cursor:pointer;color:#666;line-height:1;padding:0}' +
            '#wl-list-picker-modal .wl-list-modal-body{padding:12px 20px;overflow-y:auto;flex:1}' +
            '#wl-list-picker-modal .wl-list-option{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #f3f4f6;cursor:pointer}' +
            '#wl-list-picker-modal .wl-list-option:last-child{border-bottom:none}' +
            '#wl-list-picker-modal .wl-list-option input{width:18px;height:18px;cursor:pointer;flex-shrink:0}' +
            '#wl-list-picker-modal .wl-list-option-label{flex:1;font-size:15px;font-weight:600;color:#1a1a1a}' +
            '#wl-list-picker-modal .wl-list-option-count{font-size:13px;color:#6b7280}' +
            '#wl-list-picker-modal .wl-list-create-row{display:flex;gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid #eee}' +
            '#wl-list-picker-modal .wl-list-create-input{flex:1;padding:8px 12px;border:1px solid #d1d5db;border-radius:6px;font-size:14px}' +
            '#wl-list-picker-modal .wl-list-create-btn{padding:8px 14px;background:#f3f4f6;border:1px solid #d1d5db;border-radius:6px;font-size:13px;cursor:pointer;white-space:nowrap}' +
            '#wl-list-picker-modal .wl-list-modal-footer{display:flex;gap:10px;justify-content:flex-end;padding:14px 20px 18px;border-top:1px solid #eee}' +
            '#wl-list-picker-modal .wl-list-btn{padding:10px 20px;border-radius:6px;font-size:14px;font-weight:600;cursor:pointer;border:none;display:inline-flex;align-items:center;justify-content:center;min-width:72px}' +
            '#wl-list-picker-modal .wl-list-btn-cancel{background:#f3f4f6;color:#374151}' +
            '#wl-list-picker-modal .wl-list-btn-save{background:#1a1a1a;color:#fff}' +
            '#wl-list-picker-modal .wl-list-btn-save:disabled:not(.wl-btn-loading),#wl-list-picker-modal .wl-list-create-btn:disabled:not(.wl-btn-loading){opacity:.65;cursor:not-allowed}' +
            '#wl-list-picker-modal .wl-list-create-btn{display:inline-flex;align-items:center;justify-content:center;min-width:64px}' +
            '#wl-list-picker-modal .wl-btn-loading{position:relative;color:transparent!important;pointer-events:none;opacity:1!important}' +
            '#wl-list-picker-modal .wl-btn-loading::after{content:"";position:absolute;width:16px;height:16px;top:50%;left:50%;margin:-8px 0 0 -8px;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:wl-list-spin .7s linear infinite}' +
            '#wl-list-picker-modal .wl-btn-loading.wl-btn-loading--dark::after{border-color:rgba(17,24,39,.2);border-top-color:#1a1a1a}' +
            '@keyframes wl-list-spin{to{transform:rotate(360deg)}}' +
            '#wl-list-picker-modal .wl-list-error{color:#dc2626;font-size:13px;margin-top:8px;display:none}';

        var styleEl = document.createElement('style');
        styleEl.textContent = styles;
        document.head.appendChild(styleEl);

        var modalEl = document.createElement('div');
        modalEl.id = 'wl-list-picker-modal';
        modalEl.innerHTML =
            '<div class="wl-list-modal-content" role="dialog" aria-modal="true">' +
                '<div class="wl-list-modal-header">' +
                    '<h3 id="wl-list-modal-title"></h3>' +
                    '<button type="button" class="wl-list-modal-close" aria-label="Close">&times;</button>' +
                '</div>' +
                '<div class="wl-list-modal-body">' +
                    '<div id="wl-list-options"></div>' +
                    '<div class="wl-list-create-row" id="wl-list-create-row" style="display:none">' +
                        '<input type="text" class="wl-list-create-input" id="wl-list-create-input" maxlength="100" />' +
                        '<button type="button" class="wl-list-create-btn" id="wl-list-create-btn"></button>' +
                    '</div>' +
                    '<div class="wl-list-error" id="wl-list-error"></div>' +
                '</div>' +
                '<div class="wl-list-modal-footer">' +
                    '<button type="button" class="wl-list-btn wl-list-btn-cancel" id="wl-list-cancel-btn"></button>' +
                    '<button type="button" class="wl-list-btn wl-list-btn-save" id="wl-list-save-btn"></button>' +
                '</div>' +
            '</div>';
        document.body.appendChild(modalEl);

        modalEl.querySelector('.wl-list-modal-close').addEventListener('click', function () { closeListModal(true); });
        modalEl.querySelector('#wl-list-cancel-btn').addEventListener('click', function () { closeListModal(true); });
        modalEl.querySelector('#wl-list-save-btn').addEventListener('click', handleListModalSave);
        modalEl.querySelector('#wl-list-create-btn').addEventListener('click', handleCreateListInModal);
        modalEl.addEventListener('click', function (e) {
            if (e.target === modalEl) closeListModal(true);
        });

        listModalCreated = true;
    }

    var listModalState = null;

    function setButtonLoading(btn, isLoading, darkSpinner) {
        if (!btn) return;
        if (isLoading) {
            btn.disabled = true;
            btn.classList.add('wl-btn-loading');
            if (darkSpinner) btn.classList.add('wl-btn-loading--dark');
            btn.setAttribute('aria-busy', 'true');
        } else {
            btn.disabled = false;
            btn.classList.remove('wl-btn-loading', 'wl-btn-loading--dark');
            btn.removeAttribute('aria-busy');
        }
    }

    function closeListModal(cancelled) {
        var modal = document.getElementById('wl-list-picker-modal');
        var saveBtn = document.getElementById('wl-list-save-btn');
        var createBtn = document.getElementById('wl-list-create-btn');
        if (modal) modal.classList.remove('active');
        setButtonLoading(saveBtn, false);
        setButtonLoading(createBtn, false, true);
        if (cancelled && listModalState && listModalState.onCancel) {
            listModalState.onCancel();
        }
        listModalState = null;
    }

    async function fetchCustomerLists(forceRefresh) {
        if (!multipleWishlistsEnabled) return [];

        var now = Date.now();
        if (!forceRefresh && listsCache && (now - listsCacheTime) < LISTS_CACHE_TTL) {
            return listsCache;
        }

        var data = await window.apiHandlerWishlist('/get-lists', {
            method: 'POST',
            body: JSON.stringify({ customer_id: customerId })
        });

        if (data && data.success && data.wishlists) {
            listsCache = data.wishlists.slice().sort(function (a, b) {
                if (!!a.is_default !== !!b.is_default) {
                    return a.is_default ? -1 : 1;
                }
                return (a.id || 0) - (b.id || 0);
            });
            listsCacheTime = now;
            return listsCache;
        }

        return [];
    }

    function invalidateListsCache() {
        listsCache = null;
        listsCacheTime = 0;
    }

    // Keep the cached lists accurate after an optimistic save without a refetch.
    function adjustListsCacheCounts(listIds, delta) {
        if (!listsCache) return;
        listsCache.forEach(function (list) {
            if (listIds.indexOf(Number(list.id)) !== -1) {
                list.item_count = Math.max(0, (list.item_count || 0) + delta);
            }
        });
    }

    async function checkProductWishlistStatus(productId, variantId) {
        var payload = Object.assign({
            product_id: productId,
            variant_id: variantId
        }, getIdentityPayload());

        var data = await window.apiHandlerWishlist('/check-wishlist', {
            method: 'POST',
            body: JSON.stringify(payload)
        });

        return {
            isWishlisted: !!(data && data.success && data.is_wishlisted),
            wishlistIds: (data && data.wishlist_ids) ? data.wishlist_ids.map(Number) : []
        };
    }

    function renderListOptions(lists, selectedIds, mode) {
        var container = document.getElementById('wl-list-options');
        if (!container) return;

        container.innerHTML = '';

        lists.forEach(function (list) {
            var option = document.createElement('label');
            option.className = 'wl-list-option';

            var checked = selectedIds.indexOf(Number(list.id)) !== -1;
            option.innerHTML =
                '<input type="checkbox" value="' + list.id + '"' + (checked ? ' checked' : '') + ' />' +
                '<span class="wl-list-option-label"' + (list.is_default ? ' style="font-weight:700"' : '') + '>' + escapeHtml(list.name) + '</span>' +
                '<span class="wl-list-option-count">(' + (list.item_count || 0) + ')</span>';

            container.appendChild(option);
        });
    }

    function escapeHtml(str) {
        var div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function getSelectedListIds() {
        var container = document.getElementById('wl-list-options');
        if (!container) return [];

        return Array.from(container.querySelectorAll('input[type="checkbox"]:checked'))
            .map(function (cb) { return parseInt(cb.value, 10); });
    }

    function showListError(message) {
        var el = document.getElementById('wl-list-error');
        if (!el) return;
        el.textContent = message;
        el.style.display = message ? 'block' : 'none';
    }

    function openWishlistListModal(options) {
        return new Promise(function (resolve, reject) {
            options = options || {};
            ensureListModal();

            var modal = document.getElementById('wl-list-picker-modal');
            var mode = options.mode || 'add';
            var lists = options.lists || [];
            var preselectedIds = (options.preselectedIds || []).map(Number);

            listModalState = {
                mode: mode,
                productId: options.productId,
                variantId: options.variantId,
                productHandle: options.productHandle,
                initialWishlistIds: mode === 'remove' ? preselectedIds.slice() : [],
                onFail: options.onFail,
                onComplete: options.onComplete,
                resolve: resolve,
                reject: reject,
                onCancel: function () {
                    reject(new Error('cancelled'));
                }
            };

            document.getElementById('wl-list-modal-title').textContent =
                mode === 'remove' ? t('extension.list_modal.remove_title') : t('extension.list_modal.add_title');
            document.getElementById('wl-list-cancel-btn').textContent = t('extension.list_modal.cancel');
            document.getElementById('wl-list-save-btn').textContent = t('extension.list_modal.save');
            document.getElementById('wl-list-create-btn').textContent = t('extension.list_modal.create');
            document.getElementById('wl-list-create-input').placeholder = t('extension.list_modal.create_placeholder');

            var createRow = document.getElementById('wl-list-create-row');
            createRow.style.display = mode === 'add' ? 'flex' : 'none';

            renderListOptions(lists, preselectedIds, mode);
            showListError('');

            var saveBtn = document.getElementById('wl-list-save-btn');
            var createBtn = document.getElementById('wl-list-create-btn');
            setButtonLoading(saveBtn, false);
            setButtonLoading(createBtn, false, true);

            modal.classList.add('active');
        });
    }

    async function handleCreateListInModal() {
        var input = document.getElementById('wl-list-create-input');
        var createBtn = document.getElementById('wl-list-create-btn');
        var name = (input.value || '').trim();
        if (!name) return;
        if (createBtn && createBtn.classList.contains('wl-btn-loading')) return;

        showListError('');
        setButtonLoading(createBtn, true, true);

        try {
            var data = await window.apiHandlerWishlist('/create-list', {
                method: 'POST',
                body: JSON.stringify({ customer_id: customerId, name: name })
            });

            if (data && data.success && data.wishlist) {
                input.value = '';
                invalidateListsCache();
                var lists = await fetchCustomerLists(true);
                var selected = getSelectedListIds();
                selected.push(Number(data.wishlist.id));
                renderListOptions(lists, selected, listModalState.mode);
            } else if (data && data.errors && data.errors.name) {
                showListError(data.errors.name[0]);
            }
        } catch (err) {
            console.error('Error creating wishlist:', err);
            showListError(t('extension.list_modal.create_failed'));
        } finally {
            setButtonLoading(createBtn, false, true);
        }
    }

    async function handleListModalSave() {
        if (!listModalState) return;

        var selectedIds = getSelectedListIds();

        if (selectedIds.length === 0) {
            showListError(t('extension.list_modal.select_one'));
            return;
        }

        // Capture everything before closing, closeListModal() clears listModalState.
        var state = listModalState;
        var mode = state.mode;
        var complete = state.onComplete;
        var fail = state.onFail;
        var resolve = state.resolve;
        var reject = state.reject;
        var selectedCount = selectedIds.length;

        var isWishlisted;
        var nextWishlistIds;
        if (mode === 'add') {
            isWishlisted = true;
            nextWishlistIds = selectedIds.slice();
        } else {
            nextWishlistIds = (state.initialWishlistIds || []).filter(function (id) {
                return selectedIds.indexOf(id) === -1;
            });
            isWishlisted = nextWishlistIds.length > 0;
        }

        var payload = Object.assign({
            product_id: state.productId,
            variant_id: state.variantId,
            wishlist_ids: selectedIds
        }, getIdentityPayload());

        if (mode === 'add') {
            payload.product_handle = state.productHandle || '';
        }

        closeListModal(false);
        if (complete) {
            complete(isWishlisted, selectedCount, nextWishlistIds);
        }

        try {
            var endpoint = mode === 'add' ? '/add-wishlist' : '/remove-wishlist';
            var data = await window.apiHandlerWishlist(endpoint, {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (data && data.success) {
                adjustListsCacheCounts(selectedIds, mode === 'add' ? 1 : -1);
                fetchHeaderWishlistCount(data);
                if (resolve) {
                    resolve({
                        isWishlisted: isWishlisted,
                        count: selectedCount,
                        wishlistIds: nextWishlistIds,
                        total: data.total
                    });
                }
            } else {
                invalidateListsCache();
                if (fail) fail();
                if (reject) reject(new Error('save_failed'));
            }
        } catch (err) {
            console.error('Error saving wishlist selection:', err);
            invalidateListsCache();
            if (fail) fail(err);
            if (reject) reject(err);
        }
    }

    function clearBtnStatusCache(btn) {
        delete btn.dataset.wlStatusVariant;
        delete btn.dataset.wlWishlisted;
        delete btn.dataset.wlWishlistIds;
    }

    function setBtnStatusCache(btn, isWishlisted, wishlistIds, variantId) {
        btn.dataset.wlWishlisted = isWishlisted ? 'true' : 'false';
        btn.dataset.wlWishlistIds = JSON.stringify((wishlistIds || []).map(Number));
        if (variantId) {
            btn.dataset.wlStatusVariant = String(variantId);
        }
    }

    function applyMultiWishlistBtnState(btn, isWishlisted) {
        updatePDPButton(btn, isWishlisted);
        btn.setAttribute('data-added', isWishlisted ? 'true' : 'false');
        if (isWishlisted) btn.classList.add('wl-active');
        else btn.classList.remove('wl-active');
    }

    async function handleMultiWishlistClick(btn, productId, variantId, productHandle, cachedStatus) {
        try {
            var status, lists;

            if (cachedStatus) {
                // Status already known from the page-load check, only lists are needed
                // (usually served from the prewarmed cache).
                status = cachedStatus;
                lists = await fetchCustomerLists();
            } else {
                var results = await Promise.all([
                    checkProductWishlistStatus(productId, variantId),
                    fetchCustomerLists()
                ]);
                status = results[0];
                lists = results[1];
            }

            if (lists.length === 0) {
                lists = await fetchCustomerLists(true);
            }

            function revertBtn(err) {
                applyMultiWishlistBtnState(btn, status.isWishlisted);
                setBtnStatusCache(btn, status.isWishlisted, status.wishlistIds || [], variantId);
                toastLimitOrFailed(err);
                fetchHeaderWishlistCount();
            }

            if (status.isWishlisted) {
                var containingLists = lists.filter(function (list) {
                    return status.wishlistIds.indexOf(Number(list.id)) !== -1;
                });

                var removeResult = await openWishlistListModal({
                    mode: 'remove',
                    lists: containingLists,
                    preselectedIds: status.wishlistIds,
                    productId: productId,
                    variantId: variantId,
                    onComplete: function (isWishlisted, count, wishlistIds) {
                        applyMultiWishlistBtnState(btn, isWishlisted);
                        setBtnStatusCache(btn, isWishlisted, wishlistIds || [], variantId);
                    },
                    onFail: revertBtn
                });
                showToast(
                    removeResult.isWishlisted ? t('extension.toast.updated') : t('extension.toast.removed'),
                    removeResult.isWishlisted ? '/apps/wishlist' : null
                );
            } else {
                var addResult = await openWishlistListModal({
                    mode: 'add',
                    lists: lists,
                    preselectedIds: [],
                    productId: productId,
                    variantId: variantId,
                    productHandle: productHandle,
                    onComplete: function (isWishlisted, count, wishlistIds) {
                        applyMultiWishlistBtnState(btn, isWishlisted);
                        setBtnStatusCache(btn, isWishlisted, wishlistIds || [], variantId);
                    },
                    onFail: revertBtn
                });
                notifyWishlistAdded({
                    productId: productId,
                    variantId: variantId,
                    handle: productHandle,
                    btn: btn
                }, {
                    wishlistIds: addResult.wishlistIds || [],
                    addedCount: addResult.count || 1
                });
                showToast(
                    t('extension.toast.added_to_lists', { count: addResult.count || 1 }),
                    '/apps/wishlist',
                    'added'
                );
            }

            return status;
        } catch (err) {
            if (err && err.message !== 'cancelled') {
                console.error('Error opening wishlist modal:', err);
            }
            return null;
        }
    }

    // =========================================================================
    // Merge Guest Wishlist on Login
    // =========================================================================

    async function mergeGuestWishlistOnLogin() {
        var storedUUID = localStorage.getItem('wl_guest_uuid');
        if (!isLoggedIn || !storedUUID) return;

        try {
            var data = await window.apiHandlerWishlist('/merge-guest-wishlist', {
                method: 'POST',
                body: JSON.stringify({ guest_uuid: storedUUID, customer_id: customerId, locale: storeLocale })
            });

            if (data && data.success) {
                localStorage.removeItem('wl_guest_uuid');
                localStorage.removeItem('wl_guest_email');
                localStorage.removeItem('wl_guest_email_dismissed');
                guestUUID = null;
                await fetchHeaderWishlistCount();
            }
        } catch (err) {
            console.error('Error merging guest wishlist:', err);
        }
    }

    // =========================================================================
    // PDP (Product Detail Page) Wishlist Button
    // =========================================================================

    var pdpVariantTimers = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
    var pdpVariantListenerAttached = false;
    var pdpObserverAttached = false;

    function revealPDPButton(btn) {
        btn.style.display = btn.classList.contains('wl-btn--icon-only') ? 'inline-flex' : 'block';
    }

    // Quick-view modals on collection pages render this same product block, but
    // window.wishlistPlus.wlProduct is only set for the current page (null on a
    // collection). Those buttons carry their own product id / handle.
    var QUICK_VIEW_SELECTOR = [
        '[data-quick-view]',
        '[data-quickview]',
        '[data-product-quick-view]',
        '.quick-view',
        '.quickview',
        '.quick-view-modal',
        '.quick-product',
        '.product-quick-view',
        '.modal--quick-view',
        'quick-add-modal',
        'quick-add-dialog',
        'product-modal'
    ].join(',');

    function parentOrHost(node) {
        if (!node || node === document) return null;
        if (node.parentElement) return node.parentElement;
        var root = node.getRootNode && node.getRootNode();
        if (root && root.host) return root.host;
        return null;
    }

    function buttonIsConnected(btn) {
        if (!btn) return false;
        if (document.body && document.body.contains(btn)) return true;
        var root = btn.getRootNode && btn.getRootNode();
        return !!(root && root.host && document.body && document.body.contains(root.host));
    }

    function handleFromHref(href) {
        if (!href) return '';
        var parts = String(href).split('/products/');
        if (parts.length < 2 || !parts[1]) return '';
        var handle = parts[1].split(/[?#]/)[0].split('/')[0];
        try {
            handle = decodeURIComponent(handle);
        } catch (err) {}
        return handle || '';
    }

    function isPageProductButton(btn) {
        var pageProduct = wp.wlProduct;
        if (!pageProduct || pageProduct.id == null || pageProduct.id === '') return false;
        if (btn.closest && btn.closest(QUICK_VIEW_SELECTOR)) return false;
        var id = btn.getAttribute('data-proID');
        if (id && String(id) !== String(pageProduct.id)) return false;
        return true;
    }

    function buttonProductScope(btn) {
        return btn.closest(QUICK_VIEW_SELECTOR + ', product-info, form[action*="/cart/add"]');
    }

    function findProductHandle(btn) {
        var direct = btn.getAttribute('data-proHandle');
        if (direct) return direct;

        var scope = btn.closest(QUICK_VIEW_SELECTOR + ', product-info, dialog, .modal') || buttonProductScope(btn);
        if (!scope) return '';

        var host = (scope.matches('[data-product-handle], [data-product-url]') ? scope : null) ||
            scope.querySelector('[data-product-handle], [data-product-url]');
        if (host) {
            var marked = host.getAttribute('data-product-handle');
            if (marked) return marked;
            var fromUrl = handleFromHref(host.getAttribute('data-product-url') || host.getAttribute('data-url'));
            if (fromUrl) return fromUrl;
        }

        // Only trust a product link when the quick view contains a single product.
        var handles = [];
        scope.querySelectorAll('a[href*="/products/"]').forEach(function (link) {
            var handle = handleFromHref(link.getAttribute('href'));
            if (handle && handles.indexOf(handle) === -1) handles.push(handle);
        });
        return handles.length === 1 ? handles[0] : '';
    }

    function readScopedVariantId(btn) {
        var form = btn.closest('form[action*="/cart/add"]');
        if (!form) {
            var scope = buttonProductScope(btn);
            form = scope ? scope.querySelector('form[action*="/cart/add"]') : null;
        }
        if (!form) return '';
        var input = form.querySelector('[name="id"]');
        return input && input.value ? String(input.value) : '';
    }

    async function resolveQuickViewProduct(btn, preferredVariantId) {
        var productId = btn.getAttribute('data-proID');
        var handle = findProductHandle(btn);
        var variantId = preferredVariantId || readScopedVariantId(btn) || btn.getAttribute('data-varID') || '';
        var productData = null;

        if (handle && (!productId || !variantId)) {
            var response = await fetch('/products/' + handle + '.js');
            if (!response.ok) throw new Error('product fetch failed');
            productData = await response.json();
            if (!productId && productData.id) {
                productId = String(productData.id);
                btn.setAttribute('data-proID', productId);
            }
            if (!variantId && productData.variants && productData.variants[0]) {
                variantId = String(productData.variants[0].id);
            }
        }

        if (handle) btn.setAttribute('data-proHandle', handle);
        if (variantId) btn.setAttribute('data-varID', String(variantId));
        if (!productId || !variantId) return null;

        return {
            id: parseInt(productId, 10),
            handle: handle || '',
            variantId: String(variantId),
            productJson: productData
        };
    }

    function productForButton(btn, preferredVariantId) {
        if (isPageProductButton(btn)) {
            var wlProduct = wp.wlProduct;
            var variantId = preferredVariantId || btn.getAttribute('data-varID') ||
                wlProduct.selected_or_first_available_variant?.id ||
                wlProduct.variants?.[0]?.id;
            return Promise.resolve({
                id: wlProduct.id,
                handle: wlProduct.handle || '',
                variantId: variantId ? String(variantId) : ''
            });
        }
        return resolveQuickViewProduct(btn, preferredVariantId);
    }

    function wishlistButtonFromEvent(e) {
        var path = typeof e.composedPath === 'function' ? e.composedPath() : [];
        for (var i = 0; i < path.length; i++) {
            var node = path[i];
            if (node && node.matches && node.matches('.wl-btn[data-wishlist]')) return node;
        }
        if (e.target && e.target.closest) return e.target.closest('.wl-btn[data-wishlist]');
        return null;
    }

    function wishlistButtonsNear(target) {
        var quickView = target.closest ? target.closest(QUICK_VIEW_SELECTOR) : null;
        if (quickView) {
            var inView = quickView.querySelectorAll('.wl-btn[data-wishlist]');
            if (inView.length) return inView;
        }

        var node = target;
        while (node) {
            if (node.querySelectorAll && node !== document.body && node !== document.documentElement) {
                var found = node.querySelectorAll('.wl-btn[data-wishlist]');
                if (found.length) {
                    if (!quickView) {
                        var pageButtons = Array.prototype.filter.call(found, function (btn) {
                            return !(btn.closest && btn.closest(QUICK_VIEW_SELECTOR));
                        });
                        if (pageButtons.length) return pageButtons;
                    }
                    return found;
                }
            }
            node = parentOrHost(node);
        }
        return document.querySelectorAll('.wl-btn[data-wishlist]');
    }

    function variantValue(form) {
        if (!form) return '';
        var el = form.querySelector('[name="id"]');
        return el && el.value ? String(el.value) : '';
    }

    function checkPDPButtonStatus(btn, variantId) {
        if (isGuest && (!guestWishlistEnabled || !guestUUID)) return;

        var gen = btn.dataset.wlClickGen || '0';

        productForButton(btn, variantId).then(function (product) {
            if (!product || !product.id || !product.variantId) return;
            if ((btn.dataset.wlClickGen || '0') !== gen) return;

            var vid = product.variantId;
            var payload = Object.assign({ product_id: product.id, variant_id: vid }, getIdentityPayload());

            return window.apiHandlerWishlist('/check-wishlist', {
                method: 'POST',
                body: JSON.stringify(payload)
            }).then(function (data) {
                if ((btn.dataset.wlClickGen || '0') !== gen) return;
                if (data && data.success && data.is_wishlisted !== undefined) {
                    updatePDPButton(btn, data.is_wishlisted);

                    // Cache list membership so the multi-wishlist modal can open
                    // without repeating this status call on click.
                    if (multipleWishlistsEnabled) {
                        btn.dataset.wlStatusVariant = String(vid);
                        btn.dataset.wlWishlisted = data.is_wishlisted ? 'true' : 'false';
                        btn.dataset.wlWishlistIds = JSON.stringify((data.wishlist_ids || []).map(Number));
                    }
                }
            });
        }).catch(function (err) {
            console.error('Error checking wishlist status:', err);
        });
    }

    function debouncedPDPButtonCheck(btn, variantId) {
        var state = pdpVariantTimers ? pdpVariantTimers.get(btn) : btn.__wlVariantState;
        if (!state) {
            state = { timer: null, lastVariant: null };
            if (pdpVariantTimers) {
                pdpVariantTimers.set(btn, state);
            } else {
                btn.__wlVariantState = state;
            }
        }

        if (state.timer) clearTimeout(state.timer);
        state.timer = setTimeout(function () {
            if (variantId && variantId !== state.lastVariant) {
                state.lastVariant = variantId;
                checkPDPButtonStatus(btn, variantId);
            }
        }, 100);
    }

    function applyPDPVariantToButton(btn, newId) {
        if (!newId || !buttonIsConnected(btn)) return false;
        btn.setAttribute('data-varID', String(newId));
        debouncedPDPButtonCheck(btn, String(newId));
        return true;
    }

    function handlePDPVariantChange(e) {
        var target = e.target;
        if (!target || !target.matches) return;

        var isVariantInput =
            target.matches(
                "[name='id'], .single-option-selector, .single-option-selector__radio, " +
                "select[data-option], select[data-index], [name='option-1'], " +
                "input[data-variant-id], input[data-option-value-id]"
            ) ||
            !!target.closest(
                '.product-single__variants, variant-selects, variant-radios, ' +
                'variant-picker, .variant-picker__form, [data-variant-picker]'
            );

        if (!isVariantInput) return;

        // Only buttons in the same product/quick-view container. A collection
        // quick view must not rewrite the variant on every other wishlist button.
        var wishlistBtns = wishlistButtonsNear(target);
        if (wishlistBtns.length === 0) return;

        function applyVariantToAll(newId) {
            if (!newId) return false;
            wishlistBtns.forEach(function (btn) {
                applyPDPVariantToButton(btn, newId);
            });
            return true;
        }

        // Radio/swatch inputs (e.g. Horizon-style pickers) carry the
        // resolved variant id directly on the input.
        if (applyVariantToAll(target.getAttribute('data-variant-id'))) return;

        var form = target.closest ? target.closest('form') : null;
        if (applyVariantToAll(variantValue(form))) return;

        // Some themes update the hidden [name="id"] input or the URL
        // ?variant= param asynchronously after the change event.
        setTimeout(function () {
            var f = form;
            if (!f && wishlistBtns[0]) {
                var scope = buttonProductScope(wishlistBtns[0]);
                if (scope) {
                    f = scope.matches('form[action*="/cart/add"], form')
                        ? scope
                        : scope.querySelector('form[action*="/cart/add"]');
                }
            }
            var id = variantValue(f);
            if (!id && wishlistBtns[0] && isPageProductButton(wishlistBtns[0])) {
                id = getQueryParam('variant');
            }
            applyVariantToAll(id);
        }, 250);
    }

    function attachPDPVariantListener() {
        if (pdpVariantListenerAttached) return;
        pdpVariantListenerAttached = true;
        document.addEventListener('change', handlePDPVariantChange, true);
    }

    function initPDPButton(btn) {
        if (btn.dataset.wlInitialized) return;
        btn.dataset.wlInitialized = 'true';
        revealPDPButton(btn);

        checkPDPButtonStatus(btn);

        // The anchor has no href (Lighthouse crawlability), so Enter/Space
        // don't activate it natively; forward them to the click handler.
        btn.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                btn.click();
            }
        });

        btn.addEventListener('click', function (e) {
            // Quick-view clicks are handled in the capture phase so a modal
            // that stops the event still cannot swallow them.
            if (!isPageProductButton(btn)) return;
            e.preventDefault();
            onWishlistButtonClick(btn);
        });
    }

    var quickViewClickBound = false;

    function bindQuickViewWishlistClicks() {
        if (quickViewClickBound) return;
        quickViewClickBound = true;

        // Window capture runs before theme modal handlers, which often stop
        // clicks on links inside a quick view before they reach the button.
        window.addEventListener('click', function (e) {
            var btn = wishlistButtonFromEvent(e);
            if (!btn || isPageProductButton(btn)) return;
            e.preventDefault();
            e.stopPropagation();
            if (!btn.dataset.wlInitialized) initPDPButton(btn);
            onWishlistButtonClick(btn);
        }, true);
    }

    async function onWishlistButtonClick(btn) {
        if (btn.dataset.wlBusy === '1') return;
        if (isGuest && !guestWishlistEnabled) { showLoginPopup(); return; }

        btn.dataset.wlClickGen = String((parseInt(btn.dataset.wlClickGen || '0', 10) || 0) + 1);
        btn.dataset.wlBusy = '1';

        try {
            var product;
            try {
                product = await productForButton(btn);
            } catch (err) {
                console.error('Error resolving quick view product:', err);
                return;
            }
            if (!product || !product.id || !product.variantId) return;

            var variantId = product.variantId;

            if (multipleWishlistsEnabled) {
                var cachedStatus = null;
                if (btn.dataset.wlStatusVariant === String(variantId) && btn.dataset.wlWishlistIds !== undefined) {
                    try {
                        cachedStatus = {
                            isWishlisted: btn.dataset.wlWishlisted === 'true',
                            wishlistIds: JSON.parse(btn.dataset.wlWishlistIds).map(Number)
                        };
                    } catch (parseErr) {
                        cachedStatus = null;
                    }
                }
                await handleMultiWishlistClick(btn, product.id, variantId, product.handle, cachedStatus);
                return;
            }

            var isAdding = btn.getAttribute('data-added') !== 'true';

            updatePDPButton(btn, isAdding);

            var payload = Object.assign(
                { product_id: product.id, variant_id: variantId },
                getIdentityPayload()
            );
            if (isAdding) payload.product_handle = product.handle || '';

            try {
                var data = await window.apiHandlerWishlist(isAdding ? '/add-wishlist' : '/remove-wishlist', {
                    method: 'POST',
                    body: JSON.stringify(payload)
                });

                if (data && data.success) {
                    handleGuestResponse(data);
                    fetchHeaderWishlistCount(data);
                    if (isAdding) {
                        notifyWishlistAdded({
                            productId: product.id,
                            variantId: variantId,
                            handle: product.handle,
                            productJson: product.productJson,
                            btn: btn
                        }, {
                            addedCount: data.added_count != null ? data.added_count : 1,
                            wishlistIds: data.wishlist_ids ? data.wishlist_ids.map(Number) : [],
                            guestUuid: data.guest_uuid || null,
                            message: data.message || ''
                        });
                    }
                    showToast(
                        isAdding ? t('extension.toast.added') : t('extension.toast.removed'),
                        isAdding ? '/apps/wishlist' : null,
                        isAdding ? 'added' : null
                    );
                    if (isAdding) maybePromptGuestEmail();
                } else {
                    updatePDPButton(btn, !isAdding);
                }
            } catch (err) {
                console.error('Error with wishlist operation:', err);
                updatePDPButton(btn, !isAdding);
                if (isAdding) toastLimitOrFailed(err);
            }
        } finally {
            delete btn.dataset.wlBusy;
        }
    }

    function initPDPButtons() {
        attachPDPVariantListener();
        bindQuickViewWishlistClicks();

        document.querySelectorAll('.wl-btn[data-wishlist]').forEach(initPDPButton);
    }

    function observePDPButtons() {
        if (pdpObserverAttached) return;
        pdpObserverAttached = true;

        var debounceTimer;
        new MutationObserver(function () {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(initPDPButtons, 50);
        }).observe(document.body, { childList: true, subtree: true });

        document.addEventListener('shopify:section:load', function () {
            setTimeout(initPDPButtons, 50);
        });
    }

    function updatePDPButton(btn, isAdded) {
        btn.setAttribute('data-added', isAdded ? 'true' : 'false');
        var text = btn.querySelector('.wl-btn-title');
        if (text) text.textContent = isAdded ? t('extension.button.added_to_wishlist') : t('extension.button.add_to_wishlist');
    }

    // =========================================================================
    // Header Icon (relocate server-rendered header-icon.liquid next to cart)
    // =========================================================================

    var headerObserverAttached = false;
    var headerRelocateAttempts = 0;
    var MAX_HEADER_RELOCATE_ATTEMPTS = 30;

    var HEADER_PLACEHOLDER_SELECTORS = '#wishlist-header, #vitals-wishlist-header';

    var CART_FALLBACK_SELECTORS = [
        '[data-testid="cart-drawer-trigger"]',
        '[aria-controls*="CartDrawer"], [aria-controls*="cart-drawer"]',
        '[aria-controls*="CartSidebar"], [aria-controls*="MobileCartDrawer"]',
        '[aria-controls*="cart-sidebar" i]',
        'button[aria-label*="cart" i]',
        'a[aria-label*="cart" i]',
        'summary[aria-label*="cart" i]',
        'cart-drawer',
        'a[href^="#"][href*="cart" i]',
        '.wt-header__panel__item--cart',
        '.main-header--tools-group .tool-container .mini-cart-wrap',
        '.cart-button',
        '#cart-icon-bubble'
    ];

    function getThemeHeaderRoot() {
        return document.querySelector('header, [role="banner"], .site-header, sticky-header, page-header, site-header, store-header, header-component, [id*="header" i], .shopify-section-header, #shopify-section-header');
    }

    function isAutoHeaderIconEnabled() {
        var embedSettings = wp.embedSettings || {};
        return embedSettings.disable_header_icon !== true;
    }

    function getRelocatableHeaderIcon() {
        return document.getElementById('wl-header-icon-root') ||
            document.querySelector('.wl-header-icon-wrapper[data-wl-relocate="true"]');
    }

    function getHeaderIconLink(root) {
        if (!root) return null;
        if (root.classList && root.classList.contains('wl-header-icon-link')) return root;
        return root.querySelector('.wl-header-icon-link');
    }

    function isInHeader(el) {
        if (el.closest('footer, [role="contentinfo"], site-footer, store-footer, [id*="footer" i], [class*="footer"]')) {
            return false;
        }
        return !!el.closest(
            'header, [role="banner"], .site-header, sticky-header, page-header, ' +
            'site-header, store-header, header-component, [id*="header" i], [class*="header"], nav'
        );
    }

    function findCartLink() {
        var best = null;
        var bestScore = -1;
        var cartLinks = document.querySelectorAll('a[href="/cart"], a[href$="/cart"], a[href^="#"][href*="cart" i]');

        for (var i = 0; i < cartLinks.length; i++) {
            var el = cartLinks[i];
            if (el.offsetWidth === 0 && el.offsetHeight === 0) continue;
            if (!isInHeader(el)) continue;
            if (el.closest(
                '[id*="drawer" i], [class*="drawer"], [id*="cart-panel" i], [class*="cart-panel" i], ' +
                '[class*="cart-aside" i], [aria-hidden="true"], [hidden], .cart-items, .cart__items, .site-panel'
            )) continue;

            var score = 0;
            var parent = el.parentElement || el;
            if (parent.querySelector('[class*="count"], [class*="badge"], [class*="bubble"], [data-cart-count], [data-count]')) score += 4;
            if (el.querySelector('svg, img')) score += 2;
            var hasSiblings = Array.from(parent.children).some(function (sibling) {
                return sibling !== el && (sibling.tagName === 'A' || sibling.tagName === 'BUTTON' || sibling.querySelector('svg, a, button'));
            });
            if (hasSiblings) score += 2;

            if (score > bestScore) {
                bestScore = score;
                best = el;
            }
        }

        if (best) return best;

        for (var s = 0; s < CART_FALLBACK_SELECTORS.length; s++) {
            var matches = document.querySelectorAll(CART_FALLBACK_SELECTORS[s]);
            for (var j = 0; j < matches.length; j++) {
                if (isInHeader(matches[j]) && (matches[j].offsetWidth > 0 || matches[j].offsetHeight > 0)) {
                    return matches[j];
                }
            }
        }

        return null;
    }

    function markHeaderIconVisible(root) {
        root.style.display = 'inline-flex';
        root.setAttribute('data-wl-relocated', 'true');
    }

    function relocateToPlaceholder(root) {
        var placeholder = document.querySelector(HEADER_PLACEHOLDER_SELECTORS);
        if (!placeholder) return false;

        placeholder.appendChild(root);
        root.style.margin = '0';
        markHeaderIconVisible(root);
        return true;
    }

    function relocateHeaderIconNextToCart(root) {
        var cartEl = findCartLink();
        if (!cartEl) return false;

        var slot = cartEl;
        var container = slot.parentElement;

        while (container && container.tagName !== 'BODY') {
            var tag = container.tagName;
            if (tag === 'UL' || tag === 'OL' || tag === 'HEADER' || tag === 'NAV') break;

            if (/flex|grid/.test(getComputedStyle(container).display) &&
                container.children.length > 1 &&
                !/cart|drawer/i.test(container.tagName)) break;

            var kids = Array.from(container.children).filter(function (child) {
                return ['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT'].indexOf(child.tagName) === -1;
            });
            if (kids.length > 1 &&
                kids.every(function (child) { return child.tagName === 'A' || child.tagName === 'BUTTON'; }) &&
                kids.some(function (child) { return !!child.querySelector('svg'); }) &&
                !/cart|drawer/i.test(container.className)) break;

            slot = container;
            container = container.parentElement;
        }

        if (!container || container.tagName === 'BODY') return false;

        if (container.contains(root)) {
            markHeaderIconVisible(root);
            return true;
        }

        var containerStyle = getComputedStyle(container);
        var isRTL = /row-reverse|column-reverse/.test(containerStyle.flexDirection) ||
            containerStyle.direction === 'rtl';

        var existingSlot = container.querySelector('[data-wl-slot]');
        if (existingSlot && !existingSlot.contains(root)) {
            existingSlot.remove();
        }

        if (root.parentElement && root.parentElement !== container && !(existingSlot && existingSlot.contains(root))) {
            root.parentElement.removeChild(root);
        }

        // Insert the header icon as an <a> tag directly beside cart/account icons.
        // Only wrap in <li> for list-based headers — never clone a <button> wrapper.
        var insertNode = root;
        var containerIsList = container.tagName === 'UL' || container.tagName === 'OL';

        if (containerIsList) {
            var listItem = document.createElement('LI');
            listItem.setAttribute('data-wl-slot', '');
            listItem.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;list-style:none;padding:0;margin:5px;';
            listItem.appendChild(root);
            insertNode = listItem;
        } else {
            root.setAttribute('data-wl-slot', 'true');
        }

        root.style.margin = '0';
        markHeaderIconVisible(root);
        container.insertBefore(insertNode, isRTL ? slot.nextElementSibling : slot);

        return true;
    }

    function bindHeaderIconTrigger(root) {
        var trigger = getHeaderIconLink(root);
        if (!trigger || trigger.dataset.wlBound === 'true') return;
        trigger.dataset.wlBound = 'true';
        trigger.addEventListener('click', function (e) {
            e.stopPropagation();
        });
    }

    function relocateHeaderIcon() {
        var root = getRelocatableHeaderIcon();
        if (!root) return false;

        if (headerRelocateAttempts >= MAX_HEADER_RELOCATE_ATTEMPTS) {
            return false;
        }
        headerRelocateAttempts++;

        bindHeaderIconTrigger(root);

        if (relocateToPlaceholder(root)) {
            return true;
        }

        return relocateHeaderIconNextToCart(root);
    }

    function observeHeaderForRelocate() {
        if (headerObserverAttached) return;

        var header = getThemeHeaderRoot();
        if (!header) return;

        headerObserverAttached = true;
        var debounceTimer;

        new MutationObserver(function () {
            var root = getRelocatableHeaderIcon();
            if (!root) return;

            if (root.getAttribute('data-wl-relocated') === 'true' && document.body.contains(root)) {
                return;
            }

            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(function () {
                headerRelocateAttempts = 0;
                if (relocateHeaderIcon()) {
                    fetchHeaderWishlistCount();
                }
            }, 150);
        }).observe(header, { childList: true, subtree: true });
    }

    function initHeaderIconWithRetry() {
        if (relocateHeaderIcon()) {
            observeHeaderForRelocate();
            return;
        }

        var retries = 0;
        var interval = setInterval(function () {
            retries++;
            if (relocateHeaderIcon() || retries >= 12) {
                clearInterval(interval);
                observeHeaderForRelocate();
            }
        }, 500);
    }

    function isHeaderWishlistCountEnabled() {
        var settings = window.wishlistPlus && window.wishlistPlus.embedSettings;
        if (settings && typeof settings.wishlist_count === 'boolean') {
            return settings.wishlist_count;
        }
        return document.querySelector('.wl-header-count') !== null;
    }

    function setHeaderWishlistCount(count) {
        if (!isHeaderWishlistCountEnabled()) return;

        var total = Math.max(0, parseInt(count, 10) || 0);
        headerCountValue = total;
        var label = total > 99 ? '99+' : String(total);

        document.querySelectorAll('.wl-header-count').forEach(function (badge) {
            badge.textContent = label;
            badge.style.display = total > 0 ? 'inline-flex' : 'none';
        });
    }

    async function fetchHeaderWishlistCount(result) {
        if (result && typeof result.total === 'number') {
            setHeaderWishlistCount(result.total);
            return;
        }

        if (result && typeof result.added_count === 'number' && headerCountValue !== null) {
            setHeaderWishlistCount(headerCountValue + result.added_count);
            return;
        }

        if (result && typeof result.removed_count === 'number' && headerCountValue !== null) {
            setHeaderWishlistCount(Math.max(0, headerCountValue - result.removed_count));
            return;
        }

        if (!isHeaderWishlistCountEnabled()) return;

        if (isGuest && (!guestWishlistEnabled || !guestUUID)) {
            setHeaderWishlistCount(0);
            return;
        }

        var identity = getIdentityPayload();
        if (!identity.customer_id && !identity.guest_uuid) {
            setHeaderWishlistCount(0);
            return;
        }

        try {
            var data = await window.apiHandlerWishlist('/wishlist-count', {
                method: 'POST',
                body: JSON.stringify(identity)
            });
            if (data && data.success) {
                setHeaderWishlistCount(data.total);
            }
        } catch (err) {
            console.error('Error fetching wishlist count:', err);
        }
    }

    async function revealHeaderIcons() {
        if (isAutoHeaderIconEnabled()) {
            initHeaderIconWithRetry();
        }

        document.querySelectorAll('.wl-header-icon-wrapper:not([data-wl-relocate="true"])').forEach(function (el) {
            el.style.display = 'inline-flex';
            bindHeaderIconTrigger(el);
        });

        await fetchHeaderWishlistCount();
    }

    // =========================================================================
    // Expose shared helpers for wishlist-collection.js
    // =========================================================================

    window.wlHelpers = {
        isLoggedIn: isLoggedIn,
        isGuest: isGuest,
        guestWishlistEnabled: guestWishlistEnabled,
        multipleWishlistsEnabled: multipleWishlistsEnabled,
        getGuestUUID: function () { return guestUUID; },
        getIdentityPayload: getIdentityPayload,
        handleGuestResponse: handleGuestResponse,
        maybePromptGuestEmail: maybePromptGuestEmail,
        showLoginPopup: showLoginPopup,
        showToast: showToast,
        notifyWishlistAdded: notifyWishlistAdded,
        toastLimitOrFailed: toastLimitOrFailed,
        isLimitError: isLimitError,
        getIconSVG: getIconSVG,
        refreshHeaderWishlistCount: fetchHeaderWishlistCount,
        openWishlistListModal: openWishlistListModal,
        fetchCustomerLists: fetchCustomerLists,
        checkProductWishlistStatus: checkProductWishlistStatus,
        handleMultiWishlistClick: handleMultiWishlistClick,
        initPDPButtons: initPDPButtons
    };

    // =========================================================================
    // Initialize
    // =========================================================================

    async function init() {
        if (wp.applyDataI18n) wp.applyDataI18n(document);

        // Prewarm the lists cache so the multi-wishlist modal opens instantly.
        if (multipleWishlistsEnabled) {
            fetchCustomerLists().catch(function () {});
        }

        await mergeGuestWishlistOnLogin();
        initPDPButtons();
        observePDPButtons();
        await revealHeaderIcons();

        window.addEventListener('pageshow', function (e) {
            if (!e.persisted || !isAutoHeaderIconEnabled()) return;
            headerRelocateAttempts = 0;
            if (relocateHeaderIcon()) {
                fetchHeaderWishlistCount();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();

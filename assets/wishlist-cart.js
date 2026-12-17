/**
 * Cart Save for Later — injects "Save for later" on cart page and cart drawer.
 * Depends on window.wlHelpers from wishlist.js and window.wishlistPlus.settings.
 */
(function () {
    'use strict';

    if (window.__WlCartSaveForLaterLoaded) return;
    window.__WlCartSaveForLaterLoaded = true;

    var wp = window.wishlistPlus || {};
    if (!(wp.settings && wp.settings.save_for_later)) {
        // Merchant-placed snippet still renders; hide it when the setting is off.
        function hideManualSlots() {
            document.querySelectorAll('[data-wl-sfl-slot]').forEach(function (el) {
                el.setAttribute('hidden', '');
            });
        }
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', hideManualSlots);
        } else {
            hideManualSlots();
        }
        return;
    }

    var FALLBACK_STRINGS = {
        'extension.cart.save_for_later': 'Save for later',
        'extension.cart.save_error': 'Could not save for later',
        'extension.cart.remove_error': 'Could not remove from cart',
        'extension.toast.added': 'Added to wishlist',
        'extension.toast.added_to_lists': 'Added to {count} list(s)',
        'extension.toast.limit_reached': 'Wishlist limit reached'
    };

    function t(path, vars) {
        var str = wp.t ? wp.t(path, vars) : undefined;
        if (str === undefined || str === path) {
            str = FALLBACK_STRINGS[path] || path;
            if (vars && typeof str === 'string') {
                Object.keys(vars).forEach(function (key) {
                    str = str.replace(new RegExp('\\{' + key + '\\}', 'g'), String(vars[key]));
                });
            }
        }
        return str;
    }

    var h = null;
    var cartItems = [];
    var isProcessing = false;
    var pendingRetry = false;
    var _cartCache = null;
    var _cartCacheAt = 0;
    var _cartInflight = null;
    var CART_CACHE_TTL = 1500;
    var stylesInjected = false;

    function injectStyles() {
        if (stylesInjected || document.getElementById('wl-save-for-later-styles')) return;
        stylesInjected = true;
        var style = document.createElement('style');
        style.id = 'wl-save-for-later-styles';
        style.textContent =
            '.cart-save-for-later-btn{display:inline-flex;align-items:center;gap:4px;}' +
            '.cart-save-for-later-btn .wl-sfl-icon{display:inline-flex;line-height:0;color:inherit;}' +
            '.cart-save-for-later-btn .wl-sfl-icon svg{' +
            'fill:none!important;stroke:currentColor!important;stroke-width:1.5;display:block;}' +
            '.cart-save-for-later-btn .wl-sfl-icon svg path,' +
            '.cart-save-for-later-btn .wl-sfl-icon svg line{' +
            'fill:none!important;stroke:currentColor!important;}' ;
        document.head.appendChild(style);
    }

    var DRAWER_SELECTORS = [
        // Horizon / Tinker family
        'cart-drawer-component',
        'cart-items-component',
        '.cart-drawer__items',
        'scroll-hint.cart-drawer__items',
        'dialog.cart-drawer',
        // Dawn / generic
        'cart-drawer',
        'cart-notification',
        '.cart-drawer',
        '.drawer--cart',
        '#CartDrawer',
        '.mini-cart',
        '.side-cart',
        '.ajax-cart',
        '[data-cart-drawer]',
        '[data-drawer="cart"]',
        '#cart-dropdown',
        '[data-cart-dropdown]',
        '[data-sidebar-drawer]',
        '.cart__drawer',
        '.wt-cart__drawer',
        '#CartDrawer-Drawer',
        '.drawer.cart',
        'aside#CartDrawer'
    ];

    var CART_OPEN_TRIGGERS = [
        '#cart-icon-bubble',
        '[data-testid="cart-drawer-trigger"]',
        '[aria-controls*="CartDrawer" i]',
        '[aria-controls*="cart-drawer" i]',
        'cart-icon-component',
        'a[href="/cart"]',
        'a[href$="/cart"]',
        '.header__icon--cart',
        '.cart-button',
        'button[aria-label*="cart" i]',
        'a[aria-label*="cart" i]',
        'summary[aria-label*="cart" i]'
    ];

    function isMainCartPage() {
        var segments = window.location.pathname.split('/').filter(Boolean);
        return segments[0] === 'cart' || segments[1] === 'cart';
    }

    function isElementOnScreen(el) {
        if (!el) return false;
        var cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return false;
        var vw = window.innerWidth || document.documentElement.clientWidth;
        var vh = window.innerHeight || document.documentElement.clientHeight;
        var r = el.getBoundingClientRect();
        if (r.width < 5 && r.height < 5) return false;
        return r.right > 0 && r.left < vw && r.bottom > 0 && r.top < vh;
    }

    function findDialogIn(el) {
        if (!el) return null;
        if (el.tagName === 'DIALOG') return el;
        var dialog = el.querySelector && el.querySelector('dialog');
        if (dialog) return dialog;
        if (el.shadowRoot) {
            dialog = el.shadowRoot.querySelector('dialog');
            if (dialog) return dialog;
        }
        return null;
    }

    function drawerIsOpen(drawerEl) {
        if (!drawerEl) return false;
        if (drawerEl.hasAttribute('hidden') || drawerEl.hasAttribute('inert')) return false;
        if (drawerEl.getAttribute('aria-hidden') === 'true') return false;

        // Horizon: <cart-drawer-component> wraps <dialog class="cart-drawer">
        var tag = drawerEl.tagName;
        if (tag === 'CART-DRAWER-COMPONENT' || tag === 'CART-ITEMS-COMPONENT') {
            var dialog = findDialogIn(drawerEl) || findDialogIn(drawerEl.closest && drawerEl.closest('cart-drawer-component'));
            if (dialog) {
                if (dialog.open || dialog.hasAttribute('open')) return true;
                // Closed dialog — not open
                return false;
            }
            // Items container visible inside drawer host
            var items = drawerEl.querySelector && drawerEl.querySelector('.cart-drawer__items');
            if (items) return isElementOnScreen(items);
        }

        // Horizon items scroller itself
        if (
            drawerEl.classList &&
            drawerEl.classList.contains('cart-drawer__items')
        ) {
            return isElementOnScreen(drawerEl);
        }

        // Native <dialog open>
        if (tag === 'DIALOG') {
            return !!(drawerEl.open || drawerEl.hasAttribute('open'));
        }
        var nestedDialog = findDialogIn(drawerEl);
        if (nestedDialog) {
            return !!(nestedDialog.open || nestedDialog.hasAttribute('open'));
        }

        // Explicit open signals (Dawn / many themes)
        if (
            drawerEl.classList.contains('active') ||
            drawerEl.classList.contains('is-open') ||
            drawerEl.classList.contains('is-active') ||
            drawerEl.classList.contains('open') ||
            drawerEl.classList.contains('drawer--is-open') ||
            drawerEl.hasAttribute('open') ||
            drawerEl.getAttribute('aria-expanded') === 'true'
        ) {
            return true;
        }

        // Do NOT treat aria-modal alone as open — Horizon dialogs may keep it in markup.

        var cs = getComputedStyle(drawerEl);
        if (cs.display === 'none' || cs.visibility === 'hidden') return false;

        var vw = window.innerWidth || document.documentElement.clientWidth;
        var vh = window.innerHeight || document.documentElement.clientHeight;
        var r = drawerEl.getBoundingClientRect();
        if (r.height < 5) {
            var descendants = drawerEl.querySelectorAll('*');
            for (var i = 0; i < descendants.length; i++) {
                var dr = descendants[i].getBoundingClientRect();
                if (dr.width > 40 && dr.height > 40) {
                    r = dr;
                    break;
                }
            }
        }
        if (r.width < 5 && r.height < 5) return false;
        return r.right > 0 && r.left < vw && r.bottom > 0 && r.top < vh;
    }

    function findDrawerContext(el) {
        if (!el || !el.closest) return null;
        for (var i = 0; i < DRAWER_SELECTORS.length; i++) {
            try {
                var found = el.closest(DRAWER_SELECTORS[i]);
                if (found) return found;
            } catch (e) { /* ignore */ }
        }
        return null;
    }

    function findOpenCartDrawer() {
        for (var i = 0; i < DRAWER_SELECTORS.length; i++) {
            var nodes;
            try {
                nodes = document.querySelectorAll(DRAWER_SELECTORS[i]);
            } catch (e) {
                continue;
            }
            for (var j = 0; j < nodes.length; j++) {
                if (drawerIsOpen(nodes[j])) return nodes[j];
            }
        }
        return null;
    }

    function hasManualSaveForLater() {
        return !!document.querySelector('[data-wl-sfl-manual], [data-wl-sfl-slot]');
    }

    function shouldRunOnThisPage() {
        // Merchant-placed snippet in custom cart / drawer markup
        if (hasManualSaveForLater()) return true;

        if (isMainCartPage()) return true;

        // Only treat dedicated cart-page markers outside drawers as a cart page.
        var pageMarkers = document.querySelectorAll('#cart, .cart-page, [data-cart-page]');
        for (var i = 0; i < pageMarkers.length; i++) {
            var marker = pageMarkers[i];
            if (!findDrawerContext(marker)) return true;
        }

        // Horizon: visible drawer items list is enough signal the drawer is open
        var horizonItems = document.querySelector(
            'cart-drawer-component .cart-drawer__items, scroll-hint.cart-drawer__items, .cart-drawer__items'
        );
        if (horizonItems && isElementOnScreen(horizonItems)) return true;

        return !!findOpenCartDrawer();
    }

    function cartItemFromManualBtn(btn) {
        if (!btn) return null;
        var key = btn.getAttribute('data-key') || '';
        var productId = parseInt(btn.getAttribute('data-product-id'), 10);
        var variantId = parseInt(btn.getAttribute('data-variant-id'), 10);
        var handle = btn.getAttribute('data-product-handle') || '';

        if (key && cartItems.length) {
            var fromCart = cartItems.find(function (i) { return i.key === key; });
            if (fromCart) return fromCart;
        }

        if (!key || !productId || !variantId) return null;

        return {
            key: key,
            product_id: productId,
            variant_id: variantId,
            handle: handle
        };
    }

    function hydrateManualButtons() {
        injectStyles();
        var label = t('extension.cart.save_for_later');
        document.querySelectorAll('[data-wl-sfl-slot]').forEach(function (slot) {
            slot.removeAttribute('hidden');
        });
        document.querySelectorAll('[data-wl-sfl-manual]').forEach(function (btn) {
            var labelEl = btn.querySelector('.wl-sfl-label');
            if (labelEl) labelEl.textContent = label;
            else if (!btn.querySelector('.wl-sfl-icon') && !(btn.textContent || '').trim()) {
                btn.textContent = label;
            }
        });
    }

    function fillEmptyManualSlots() {
        document.querySelectorAll('[data-wl-sfl-slot]').forEach(function (slot) {
            if (slot.querySelector('.cart-save-for-later-btn, [data-wl-sfl-manual]')) return;
            var cartItem = cartItemFromManualBtn(slot);
            if (!cartItem) return;
            var link = createLink(cartItem);
            link.setAttribute('data-wl-sfl-manual', '');
            if (cartItem.key) link.setAttribute('data-key', cartItem.key);
            slot.appendChild(link);
        });
    }

    function bindManualButtons() {
        if (document._wlSflManualBound) return;
        document._wlSflManualBound = true;

        document.addEventListener('click', function (e) {
            var btn = e.target.closest && e.target.closest('[data-wl-sfl-manual]');
            if (!btn || !h) return;

            e.preventDefault();
            e.stopPropagation();

            (async function () {
                await fetchCart();
                var cartItem = cartItemFromManualBtn(btn);
                if (!cartItem) {
                    h.showToast(t('extension.cart.save_error'));
                    return;
                }
                handleSaveForLater(btn, cartItem);
            })();
        }, true);
    }

    function scheduleInject(delay) {
        setTimeout(function () {
            if (shouldRunOnThisPage()) injectLinks();
        }, typeof delay === 'number' ? delay : 300);
    }

    function invalidateCartCache() {
        _cartCache = null;
        _cartCacheAt = 0;
    }

    async function fetchCart(force) {
        if (!force && _cartCache && (Date.now() - _cartCacheAt) < CART_CACHE_TTL) {
            cartItems = _cartCache.items || [];
            return _cartCache;
        }
        if (_cartInflight) return _cartInflight;

        _cartInflight = (async function () {
            try {
                var res = await fetch('/cart.js');
                var data = await res.json();
                cartItems = data.items || [];
                _cartCache = data;
                _cartCacheAt = Date.now();
                return data;
            } catch (e) {
                console.error('[SaveForLater] Cart fetch error:', e);
                return null;
            } finally {
                _cartInflight = null;
            }
        })();

        return _cartInflight;
    }

    function collectCartSectionIds() {
        var sectionIds = [];
        var seen = {};

        function add(id) {
            if (!id || seen[id]) return;
            seen[id] = true;
            sectionIds.push(id);
        }

        document.querySelectorAll('[id^="shopify-section-"]').forEach(function (section) {
            var id = section.id.replace('shopify-section-', '');
            if (/cart/i.test(id)) add(id);
        });

        // Common Dawn / Horizon section ids even if not currently in DOM naming
        [
            'cart-drawer',
            'cart-icon-bubble',
            'main-cart-items',
            'main-cart-footer',
            'cart-notification',
            'cart-live-region-text'
        ].forEach(add);

        return sectionIds;
    }

    function applySectionHtml(sections) {
        if (!sections) return false;
        var applied = false;
        Object.keys(sections).forEach(function (id) {
            var html = sections[id];
            if (!html) return;
            var el = document.getElementById('shopify-section-' + id);
            if (!el) return;
            var tmp = document.createElement('div');
            tmp.innerHTML = html;
            var next = tmp.querySelector('#shopify-section-' + id) || tmp.firstElementChild;
            if (next) {
                el.innerHTML = next.innerHTML;
                applied = true;
            }
        });
        return applied;
    }

    async function removeFromCart(lineKey) {
        var sectionIds = collectCartSectionIds();
        var body = { id: lineKey, quantity: 0 };
        if (sectionIds.length) {
            body.sections = sectionIds.join(',');
            body.sections_url = window.location.pathname;
        }

        try {
            var res = await fetch((window.Shopify && window.Shopify.routes && window.Shopify.routes.root
                ? window.Shopify.routes.root
                : '/') + 'cart/change.js', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            invalidateCartCache();
            var cart = null;
            try {
                cart = await res.json();
            } catch (e) { /* ignore parse errors */ }
            return { success: res.ok, cart: cart };
        } catch (e) {
            return { success: false, cart: null };
        }
    }

    function updateCartCountBadges(cart) {
        if (!cart || typeof cart.item_count === 'undefined') return;
        var count = cart.item_count;
        var countText = String(count);

        document.querySelectorAll(
            '.cart-count, .cart-count-bubble, [data-cart-count], #cart-icon-bubble .cart-count-bubble, ' +
            '.header__icon--cart .cart-count-bubble, [data-header-cart-count], .wt-cart__count'
        ).forEach(function (el) {
            if (el.classList.contains('cart-count-bubble') || el.querySelector('span')) {
                var span = el.querySelector('span[aria-hidden], span');
                if (span) span.textContent = countText;
                else el.textContent = countText;
                el.classList.toggle('hidden', count === 0);
                if (count === 0) el.setAttribute('hidden', '');
                else el.removeAttribute('hidden');
            } else {
                el.textContent = countText;
            }
        });
    }

    function removeLineItemFromDom(link, cartItem) {
        if (!link) return;

        var row = link.closest('tr.save-for-later-row');
        if (row) {
            var prev = row.previousElementSibling;
            row.remove();
            if (prev && (prev.matches('tr') || prev.classList.contains('cart-item'))) {
                prev.remove();
                return;
            }
        }

        var wrapper = link.closest('.save-for-later-wrapper');
        var lineEl = link.closest(
            '.cart-item, .cart__item, .cart-line-item, .line-item, line-item, ' +
            '.cart-drawer__item, .cart-mini-item, .mini-cart__item, .minicart__item, ' +
            '.side-cart__item, .ajax-cart__item, .ajaxcart__row, .drawer__item, ' +
            '[data-cart-item], [data-line-item], [data-cart-item-key], .cart__row, .cart-row'
        );

        if (!lineEl && cartItem && cartItem.key) {
            lineEl = document.querySelector(
                '[data-key="' + cartItem.key + '"], [data-line-item-key="' + cartItem.key + '"], ' +
                '[data-cart-item-key="' + cartItem.key + '"]'
            );
        }

        if (lineEl) {
            if (wrapper && !lineEl.contains(wrapper) && wrapper.parentElement) {
                wrapper.remove();
            }
            lineEl.remove();
            return;
        }

        if (wrapper) wrapper.remove();
    }

    function notifyThemeCartUpdated(cart) {
        try {
            document.documentElement.dispatchEvent(new CustomEvent('cart:updated', {
                bubbles: true,
                detail: cart
            }));
            document.dispatchEvent(new CustomEvent('cart:updated', {
                bubbles: true,
                detail: cart
            }));
            document.dispatchEvent(new CustomEvent('cart:change', {
                bubbles: true,
                detail: { cart: cart }
            }));
            document.dispatchEvent(new CustomEvent('theme:cart:change', {
                bubbles: true,
                detail: cart
            }));
            window.dispatchEvent(new CustomEvent('cart:updated', { detail: cart }));

            if (typeof window.publish === 'function' && window.PUB_SUB_EVENTS && window.PUB_SUB_EVENTS.cartUpdate) {
                window.publish(window.PUB_SUB_EVENTS.cartUpdate, { source: 'wishlist-save-for-later', cart: cart });
            }
        } catch (e) { /* ignore theme event errors */ }

        updateCartCountBadges(cart);
    }

    function refreshAfterCartChange(link, cartItem, cart) {
        if (h && h.refreshHeaderWishlistCount) {
            h.refreshHeaderWishlistCount();
        }

        var sectionsApplied = false;
        if (cart && cart.sections) {
            sectionsApplied = applySectionHtml(cart.sections);
        }

        if (!sectionsApplied) {
            removeLineItemFromDom(link, cartItem);
        }

        notifyThemeCartUpdated(cart);

        if (isMainCartPage()) {
            setTimeout(function () {
                // If the removed line is still on screen, hard-reload as last resort.
                var stillThere = cartItem && cartItem.key && document.querySelector(
                    '[data-key="' + cartItem.key + '"], [data-line-item-key="' + cartItem.key + '"]'
                );
                if (stillThere) {
                    location.reload();
                    return;
                }
                injectLinks();
            }, 400);
        } else {
            setTimeout(injectLinks, 400);
        }
    }

    function findCartItemElements() {
        var selectors = [
            // Horizon / Tinker cart table
            '.cart-items__details',
            'tr.cart-items__table-row',
            'tr[class*="cart-items__table-row"]',
            'cart-items-component tr[data-key]',
            '.cart-drawer__items tr[data-key]',
            // Dawn + generic
            '.cart-item__details',
            '.cart-item',
            '.cart__item',
            '.cart-line-item',
            '.line-item',
            'line-item',
            '.cart-mini-item',
            '.cart-item-drawer',
            '.cart-drawer__item',
            '.cart-drawer .cart-item',
            '.drawer-cart__item',
            '.drawer__item',
            '.mini-cart__item',
            '.minicart__item',
            '.side-cart__item',
            '.ajax-cart__item',
            '.ajaxcart__row',
            '[data-cart-item]',
            '[data-line-item]',
            '[data-cart-item-key]',
            '.cart__row',
            '.cart-row',
            'table.cart tbody tr',
            '.cart-table tbody tr',
            'tr.cart-item',
            'tr[data-key]',
            'tr[data-line-item-key]',
            '.cart__items > *',
            '.cart-items-wrapper .cart-item',
            '.cart-form__contents .cart-item',
            '#cart-items .cart-item',
            '#CartItems .cart-item',
            '[data-cart-items] > *',
            '.js-cart-items > *'
        ];

        var found = new Set();

        selectors.forEach(function (sel) {
            try {
                document.querySelectorAll(sel).forEach(function (el) {
                    if (el.querySelector('a[href*="/products/"]') || el.querySelector('img')) {
                        found.add(el);
                    }
                });
            } catch (e) { /* ignore invalid selectors */ }
        });

        if (found.size === 0) {
            document.querySelectorAll('a[href*="/products/"]').forEach(function (link) {
                var parent = link.parentElement;
                for (var i = 0; i < 5 && parent; i++) {
                    if (parent.querySelector(
                        'input[type="number"], button[name="minus"], button[name="plus"], .quantity, [data-quantity], line-item-quantity, cart-quantity-selector-component'
                    )) {
                        found.add(parent);
                        break;
                    }
                    parent = parent.parentElement;
                }
            });
        }

        Array.from(found).forEach(function (el) {
            Array.from(found).forEach(function (other) {
                if (el !== other && el.contains(other)) found.delete(el);
            });
        });

        if (!isMainCartPage()) {
            found.forEach(function (el) {
                var drawerEl = findDrawerContext(el);
                if (!drawerEl || !drawerIsOpen(drawerEl)) found.delete(el);
            });
        }

        return Array.from(found);
    }

    function matchElementToCartItem(el, index) {
        var key = (el.dataset && (el.dataset.key || el.dataset.lineItemKey || el.dataset.cartItemKey)) ||
            el.getAttribute('data-key') ||
            el.getAttribute('data-line-item-key');
        if (key) {
            var byKey = cartItems.find(function (i) { return i.key === key; });
            if (byKey) return byKey;
        }

        var variantId = (el.dataset && (el.dataset.variantId || el.dataset.variant)) ||
            el.getAttribute('data-variant-id') ||
            el.getAttribute('data-variant');
        if (variantId) {
            var byVariant = cartItems.find(function (i) {
                return String(i.variant_id) === String(variantId);
            });
            if (byVariant) return byVariant;
        }

        var link = el.querySelector('a[href*="/products/"]');
        if (link) {
            var href = link.getAttribute('href') || '';
            var match = href.match(/\/products\/([^/?#]+)/);
            if (match) {
                var handle;
                try {
                    handle = decodeURIComponent(match[1]);
                } catch (e) {
                    handle = match[1];
                }
                var byHandle = cartItems.find(function (i) { return i.handle === handle; });
                if (byHandle) return byHandle;
            }
        }

        var titleEl = el.querySelector('a[href*="/products/"], .cart-item__name, .product-title, .item-title');
        if (titleEl) {
            var title = (titleEl.textContent || '').trim().toLowerCase();
            if (title) {
                var byTitle = cartItems.find(function (i) {
                    return (i.title && i.title.toLowerCase() === title) ||
                        (i.product_title && i.product_title.toLowerCase() === title);
                });
                if (byTitle) return byTitle;
            }
        }

        if (index >= 0 && index < cartItems.length) {
            return cartItems[index];
        }

        return null;
    }

    function findInjectionPoint(el) {
        var QUANTITY_SIGNALS = 'input[type="number"], [name="minus"], [name="plus"], line-item-quantity, [class*="quantity-selector"], [class*="stepper"]';
        var QUANTITY_CONTAINERS = '[class*="quantity" i]';
        var COMPARE_PRICE_RE = /compare|original|was\b|regular|before|old/i;
        var INLINE_TAGS = /^(span|em|s|del|strong|b|i|abbr|label|sup|sub)$/i;

        var slot = el.querySelector('[data-wl-sfl-slot]');
        if (slot) {
            return { node: slot, mode: 'slot' };
        }

        // Horizon: prefer unit price cell, then append under product details
        var horizonPrice = el.querySelector('.cart-items__unit-price-wrapper');
        if (horizonPrice) {
            return { node: horizonPrice, mode: 'afterend' };
        }
        var horizonDetails = el.matches && el.matches('.cart-items__details')
            ? el
            : el.querySelector('.cart-items__details');
        if (horizonDetails) {
            return { node: horizonDetails, mode: 'append' };
        }

        if (el.tagName === 'TR' || el.querySelector('td')) {
            var priceEl = el.querySelector(
                '.cart-items__unit-price-wrapper, [class*="cart-items__price"], [class*="unit-price"]'
            );
            if (priceEl) {
                return { node: priceEl, mode: 'afterend' };
            }
            var tr = el.tagName === 'TR' ? el : el.querySelector('tr');
            if (tr) {
                var colCount = tr.querySelectorAll('td, th').length || 1;
                return { node: tr, mode: 'newrow', colCount: colCount };
            }
        }

        if (el.closest('tr')) {
            return { node: el, mode: 'append' };
        }

        var detailsFooter = el.querySelector('.cart-mini-item-details-footer');
        if (detailsFooter) {
            return { node: detailsFooter, mode: 'afterend' };
        }

        var cartItemSub = el.querySelector('.cart__item-sub');
        if (cartItemSub) {
            return { node: cartItemSub, mode: 'afterend' };
        }

        var metaEl = el.querySelector('[class*="product-item-meta"], [class*="item__meta"], [class*="item__body"]');
        if (metaEl && !metaEl.querySelector(QUANTITY_SIGNALS)) {
            return { node: metaEl, mode: 'afterend' };
        }

        var quantityBlock = el.querySelector('.cart-item__quantity');
        if (quantityBlock) {
            return { node: quantityBlock, mode: 'afterend' };
        }

        var lineItemQuantity = el.querySelector('line-item-quantity, [class*="line-item-quantity" i]');
        if (lineItemQuantity) {
            return { node: lineItemQuantity, mode: 'afterend' };
        }

        var allPrices = Array.from(
            el.querySelectorAll('[class*="price" i], [class*="amount" i], [class*="cost" i], .money')
        ).filter(function (p) {
            if (COMPARE_PRICE_RE.test(p.className)) return false;
            if (p.closest(QUANTITY_CONTAINERS)) return false;
            if (p.querySelector(QUANTITY_SIGNALS)) return false;
            return true;
        });

        if (allPrices.length > 0) {
            allPrices.sort(function (a, b) {
                var aInline = INLINE_TAGS.test(a.tagName);
                var bInline = INLINE_TAGS.test(b.tagName);
                if (aInline !== bInline) return aInline ? 1 : -1;
                return a.querySelectorAll('*').length - b.querySelectorAll('*').length;
            });
            return { node: allPrices[0], mode: 'afterend' };
        }

        var detailSelectors = [
            '.cart-item__details', '.cart-item__info', '.cart-item__content',
            '[class*="item-detail"]', '[class*="item-info"]', '[class*="item-content"]',
            '[class*="product-info"]', '[class*="product-detail"]'
        ];
        for (var i = 0; i < detailSelectors.length; i++) {
            var d = el.querySelector(detailSelectors[i]);
            if (d && !d.querySelector(QUANTITY_SIGNALS)) {
                return { node: d, mode: 'append' };
            }
        }

        return { node: el, mode: 'append' };
    }

    async function handleSaveForLater(link, cartItem) {
        if (link.classList.contains('processing')) return;
        link.classList.add('processing');
        link.style.opacity = '0.5';

        function resetLink() {
            link.classList.remove('processing');
            link.style.opacity = '1';
        }

        if (h.isGuest && !h.guestWishlistEnabled) {
            h.showLoginPopup();
            resetLink();
            return;
        }

        var productId = cartItem.product_id;
        var variantId = cartItem.variant_id;
        var productHandle = cartItem.handle || '';
        var featuredImage = cartItem.featured_image;

        function notifyCartAdded(extra) {
            if (!h.notifyWishlistAdded) return;
            h.notifyWishlistAdded({
                productId: productId,
                variantId: variantId,
                handle: productHandle,
                title: cartItem.product_title || cartItem.title || null,
                image: cartItem.image || (featuredImage && (featuredImage.url || featuredImage.src)) || null
            }, extra);
        }

        try {
            if (h.multipleWishlistsEnabled && h.openWishlistListModal && h.fetchCustomerLists) {
                var lists = await h.fetchCustomerLists();
                if (!lists || lists.length === 0) {
                    lists = await h.fetchCustomerLists(true);
                }

                try {
                    var modalResult = await h.openWishlistListModal({
                        mode: 'add',
                        lists: lists || [],
                        preselectedIds: [],
                        productId: productId,
                        variantId: variantId,
                        productHandle: productHandle
                    });
                    if (!modalResult || !modalResult.isWishlisted) {
                        resetLink();
                        return;
                    }
                    var removeResult = await removeFromCart(cartItem.key);
                    if (removeResult.success) {
                        notifyCartAdded({
                            wishlistIds: modalResult.wishlistIds || [],
                            addedCount: modalResult.count || 1
                        });
                        h.showToast(
                            t('extension.toast.added_to_lists', { count: modalResult.count || 1 }),
                            '/apps/wishlist',
                            'added'
                        );
                        refreshAfterCartChange(link, cartItem, removeResult.cart);
                    } else {
                        h.showToast(t('extension.cart.remove_error'));
                        resetLink();
                    }
                } catch (err) {
                    // Modal cancelled or save failed — leave cart unchanged
                    resetLink();
                }
                return;
            }

            var alreadyInWishlist = false;
            if (h.checkProductWishlistStatus && (h.isLoggedIn || (h.guestWishlistEnabled && h.getGuestUUID()))) {
                try {
                    var status = await h.checkProductWishlistStatus(productId, variantId);
                    alreadyInWishlist = !!(status && status.isWishlisted);
                } catch (e) {
                    alreadyInWishlist = false;
                }
            }

            if (alreadyInWishlist) {
                var removeOnly = await removeFromCart(cartItem.key);
                if (removeOnly.success) {
                    h.showToast(t('extension.toast.added'), '/apps/wishlist', 'added');
                    refreshAfterCartChange(link, cartItem, removeOnly.cart);
                } else {
                    h.showToast(t('extension.cart.remove_error'));
                    resetLink();
                }
                return;
            }

            var payload = Object.assign(
                {
                    product_id: productId,
                    variant_id: variantId,
                    product_handle: productHandle
                },
                h.getIdentityPayload()
            );

            var data = await window.apiHandlerWishlist('/add-wishlist', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (!(data && data.success)) {
                h.showToast(t('extension.cart.save_error'));
                resetLink();
                return;
            }

            h.handleGuestResponse(data);
            if (h.maybePromptGuestEmail) h.maybePromptGuestEmail();

            var removeResult = await removeFromCart(cartItem.key);
            if (removeResult.success) {
                notifyCartAdded({
                    addedCount: data.added_count != null ? data.added_count : 1,
                    wishlistIds: data.wishlist_ids ? data.wishlist_ids.map(Number) : [],
                    guestUuid: data.guest_uuid || null,
                    message: data.message || ''
                });
                h.showToast(t('extension.toast.added'), '/apps/wishlist', 'added');
                refreshAfterCartChange(link, cartItem, removeResult.cart);
            } else {
                h.showToast(t('extension.cart.remove_error'));
                resetLink();
            }
        } catch (err) {
            console.error('[SaveForLater] Error:', err);
            if (h.isLimitError && h.isLimitError(err)) {
                h.showToast(t('extension.toast.limit_reached'));
            } else {
                h.showToast(t('extension.cart.save_error'));
            }
            resetLink();
        }
    }

    function createLink(cartItem) {
        injectStyles();
        var label = t('extension.cart.save_for_later');
        var link = document.createElement('a');
        link.href = '#';
        link.className = 'cart-save-for-later-btn';
        link.setAttribute('role', 'button');
        link.style.cssText =
            'display:inline-flex;align-items:center;gap:4px;color:inherit;font-size:14px;' +
            'text-decoration:underline;cursor:pointer;margin: 3px 0;white-space:nowrap;opacity:0.85;';

        // Outline only (stroke, no fill) — same look as unfilled wishlist / header icon.
        if (h.getIconSVG) {
            var icon = document.createElement('span');
            icon.className = 'wl-sfl-icon';
            icon.innerHTML = h.getIconSVG(14).replace(
                '<svg ',
                '<svg fill="none" stroke="currentColor" stroke-width="1.5" ' +
                'stroke-linecap="round" stroke-linejoin="round" ' +
                'style="fill:none;stroke:currentColor;display:block;" '
            );
            link.appendChild(icon);
        }

        var labelEl = document.createElement('span');
        labelEl.textContent = label;
        link.appendChild(labelEl);

        link.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            handleSaveForLater(link, cartItem);
        });

        return link;
    }

    async function injectLinks() {
        if (!h) return;

        if (isProcessing) {
            pendingRetry = true;
            return;
        }

        if (!shouldRunOnThisPage()) return;

        bindManualButtons();
        hydrateManualButtons();

        // Merchant-placed snippet: keep the link at that spot and never heuristic-inject.
        if (hasManualSaveForLater()) {
            await fetchCart();
            fillEmptyManualSlots();
            return;
        }

        var autoElements = findCartItemElements();
        if (autoElements.length === 0) return;

        isProcessing = true;
        pendingRetry = false;

        await fetchCart();

        if (cartItems.length === 0) {
            isProcessing = false;
            return;
        }

        var elements = findCartItemElements();
        if (elements.length === 0) {
            isProcessing = false;
            return;
        }

        elements.forEach(function (el, index) {
            if (el.querySelector('.cart-save-for-later-btn, [data-wl-sfl-manual]')) return;
            if (el.nextElementSibling && el.nextElementSibling.classList.contains('save-for-later-row')) return;

            var cartItem = matchElementToCartItem(el, index);
            if (!cartItem) return;

            // Skip auto-inject when merchant already rendered a manual button for this line
            if (cartItem.key) {
                var manuals = document.querySelectorAll('[data-wl-sfl-manual]');
                var hasManualForKey = false;
                for (var mi = 0; mi < manuals.length; mi++) {
                    if (manuals[mi].getAttribute('data-key') === cartItem.key) {
                        hasManualForKey = true;
                        break;
                    }
                }
                if (hasManualForKey) return;
            }

            var link = createLink(cartItem);
            var injection = findInjectionPoint(el);
            var target = injection.node;
            var mode = injection.mode;
            var colCount = injection.colCount;

            if (mode === 'slot') {
                if (!target.querySelector('.cart-save-for-later-btn, [data-wl-sfl-manual]')) {
                    link.setAttribute('data-wl-sfl-manual', '');
                    target.appendChild(link);
                }
                return;
            }

            var wrapper = document.createElement('div');
            wrapper.className = 'save-for-later-wrapper';
            wrapper.appendChild(link);

            if (mode === 'newrow') {
                var newTr = document.createElement('tr');
                newTr.className = 'save-for-later-row';
                var newTd = document.createElement('td');
                newTd.colSpan = colCount || 99;
                newTd.appendChild(wrapper);
                newTr.appendChild(newTd);
                target.insertAdjacentElement('afterend', newTr);

                if (getComputedStyle(target).display !== 'table-row') {
                    newTr.style.cssText = 'display:block !important;width:100% !important;';
                    newTd.style.cssText =
                        'display:block !important;width:100% !important;padding:2px 8px 8px;border:none !important;box-shadow:none !important;';
                } else {
                    newTd.style.cssText = 'padding:2px 8px 8px;';
                }
            } else if (mode === 'afterend' || mode === 'beforebegin') {
                target.insertAdjacentElement(mode, wrapper);
            } else {
                target.appendChild(wrapper);
            }

            var wrapperParent = wrapper.parentElement;
            if (wrapperParent && /grid/.test(getComputedStyle(wrapperParent).display)) {
                wrapper.style.gridColumn = '1 / -1';
                wrapper.style.width = '100%';
            }
        });

        isProcessing = false;

        if (pendingRetry) {
            pendingRetry = false;
            setTimeout(injectLinks, 200);
        }
    }

    function setupObserver() {
        bindManualButtons();

        if (shouldRunOnThisPage()) {
            injectLinks();
        }

        var mutationTimeout = null;
        var observer = new MutationObserver(function () {
            clearTimeout(mutationTimeout);
            mutationTimeout = setTimeout(function () {
                if (shouldRunOnThisPage()) injectLinks();
            }, 250);
        });
        // Attribute changes matter: themes open drawers by toggling class/aria-hidden/open
        // without adding/removing nodes — childList-only observers miss that on non-cart pages.
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['class', 'aria-hidden', 'hidden', 'open', 'style', 'aria-expanded', 'inert']
        });

        // Cart icon / drawer trigger clicks — inject after the drawer animation/open settles.
        document.addEventListener('click', function (e) {
            var trigger = null;
            for (var i = 0; i < CART_OPEN_TRIGGERS.length; i++) {
                try {
                    trigger = e.target.closest(CART_OPEN_TRIGGERS[i]);
                } catch (err) { /* ignore */ }
                if (trigger) break;
            }
            if (!trigger) return;
            scheduleInject(200);
            scheduleInject(500);
            scheduleInject(900);
        }, true);

        // Common theme / Dawn / Horizon cart events
        [
            'cart:updated',
            'cart:change',
            'cart:update',
            'cart:open',
            'cart-drawer:open',
            'theme:cart:change',
            'dispatch:cart-drawer:open',
            'dialog:open',
            'dialog-open'
        ].forEach(function (evt) {
            document.addEventListener(evt, function () {
                scheduleInject(300);
                scheduleInject(700);
            });
            window.addEventListener(evt, function () {
                scheduleInject(300);
            });
        });

        if (typeof window.subscribe === 'function' && window.PUB_SUB_EVENTS) {
            try {
                var events = [
                    window.PUB_SUB_EVENTS.cartUpdate,
                    window.PUB_SUB_EVENTS.cartOpen,
                    'cart-drawer:open'
                ];
                events.forEach(function (name) {
                    if (!name) return;
                    window.subscribe(name, function () {
                        scheduleInject(300);
                        scheduleInject(700);
                    });
                });
            } catch (e) { /* ignore */ }
        }

        var isProxyPage = window.location.pathname.indexOf('/apps/') !== -1;
        if (!isProxyPage) {
            var origFetch = window.fetch;
            window.fetch = function () {
                var args = arguments;
                var result = origFetch.apply(this, args);
                var url = String(args[0] || '');
                if (url.indexOf('/cart') !== -1) {
                    invalidateCartCache();
                    result.then(function () {
                        scheduleInject(400);
                        scheduleInject(800);
                    }).catch(function () { /* ignore */ });
                }
                return result;
            };
        }
    }

    function start(helpers) {
        h = helpers;
        setupObserver();
    }

    function waitForHelpers(attempt) {
        attempt = attempt || 0;
        if (window.wlHelpers) {
            start(window.wlHelpers);
            return;
        }
        if (attempt > 40) return;
        setTimeout(function () {
            waitForHelpers(attempt + 1);
        }, 100);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () {
            waitForHelpers(0);
        });
    } else {
        waitForHelpers(0);
    }

    window.WlCartSaveForLater = {
        refresh: function () {
            if (h) injectLinks();
        }
    };
})();

(function () {
    'use strict';

    function whenHelpersReady(cb) {
        if (window.wlHelpers) {
            cb(window.wlHelpers);
            return;
        }
        var tries = 0;
        var timer = setInterval(function () {
            tries++;
            if (window.wlHelpers) {
                clearInterval(timer);
                cb(window.wlHelpers);
            } else if (tries > 40) {
                clearInterval(timer);
            }
        }, 50);
    }

    whenHelpersReady(startCollection);

    function startCollection(h) {

    // =========================================================================
    // Collection Card Selectors
    // =========================================================================

    var COLLECTION_SELECTORS = [
        '.card__information',
        '.grid-product__content',
        '.product-card__figure',
        '.productitem__image-container',
        '.grid-product__link.quick-product__btn',
        '.product-grid .block-inner-inner',
        '.grid-item .product-item__image',
        '#ProductGridContainer .card.card--product',
        '.product--grid-image',
        '.product-item .product-item__media',
        '.card-product .relative',
        '.product-card__image-wrapper',
        '.js-grid .product-grid-item',
        '#product-grid .product-featured-image',
        '#ProductGridContainer .product-card .product-card__image-holder',
        '.grid.grid-4.grid-portable-3 .product-item__text',
        '.halo-collection-content .card-product__wrapper',
        '.product-block .product-block__image-container',
        '.tt-product.product-parent .tt-image-box',
        '.product-grid .product-card',
        '.resource-list .product-card',
        '#product-grid .product-card',
        '.resource-list__carousel .product-card',
        '.resource-list--grid product-card-link .product-card',
        '.roslff-featured-ingredients-card',
        '.collection-card',
        '.grid__item .card__media',
        '.card-product',
        '.pv-latest-card',
        '.ccg-product-card',
        '.pc-card',
        '.products-grid .product-card',
        '.search-filters__product-item',
        '.velaProBlock .velaProBlockInner',
        '#main-collection-product-grid .product-index',
        '.grid .spf-product-card',
        '.fc-slider-wrapper  .product-card',
        '.flickity-slider .product-grid-item',
        '.grid .product-grid-item',
        'grid-slider .product-grid-item',
        '.product-grid .card-wrapper',
        '.ai-kawaii-products__card-azkrgvfvmzs80sk5zraigenblock274d9d2ypyvnx',
        '#collection .product-card','.l4cl .product-card',
        '.swiper-wrapper .product-card',
        '.flickity-slider .product-item',
        '.grid__enabled .product_block_wrapper',
        '#collection-grid .product_block_wrapper',
        '.swiper-wrapper .product_block_wrapper',
        '.card-wrapper .nyshq-product-card__main',
        '.card-wrapper .card',
        '.collection__grid-content .js-product-card',
        '#ProductGridContainer .card.product-card',
        '.product-card-wrapper .product-card-media',
        '#CollectionGird .product__inner',
        '.swiper .product__inner',
        '.collection-list--grid .product__inner',
        '.product-item .product-item__image-wrapper',
        '.card__picture-container',
        '.main-collection--grid .product-card--root',
        '#collectionProductGrid .product-card__media',
        'ecx-carousel .product-card__media',
        '.collection-matrix .product-image__wrapper',
        '.products-slider .product-image__wrapper',
        '[data-product-card] [class*="tf-collection-product-image-wrapper"]',
        '[class*="product-upsells__card-"]',
        '[class*="tf-cross-sell-image-wrapper-"]',
        '.products-collection-grid .product-card',
        '.grid-carousel--products .product-card',
        '.product-tile-grid data-island',
        '.product-card--featured-image',
        '.t4s-products .t4s-product-inner',
        '.soni-product-slider .soni-product-image-wrapper',
        '.ws-collection-product-grid .ws-product-block-image',


    ];

    // =========================================================================
    // Image Target Resolution
    // =========================================================================

    function getImageTarget(card) {
        var productCard = card.closest('.product-card');
        if (productCard) {
            return productCard.querySelector('.product-card__media') || productCard;
        }

        var cardWrapper = card.closest('.card-wrapper') || card.closest('.card') || card.closest('.card--product');
        if (cardWrapper) {
            // Use .card element directly (sibling of card__content) so the button
            // is not trapped inside card__inner's stacking context.
            var cardEl = cardWrapper.querySelector('.card.card--media, .card.card--card, .card')
                || cardWrapper;
            return cardEl;
        }

        var parent = card.parentElement;
        if (parent) {
            var imgContainer = parent.querySelector('.media, .product-card__image, .product-item__image-wrapper, .product-card__image-wrapper, .product-card__figure, .productitem__image-container');
            if (imgContainer) return imgContainer;
        }

        return card;
    }

    // =========================================================================
    // Init & Button Injection
    // =========================================================================

    function initCollectionButtons() {
        var cardInfoEls = document.querySelectorAll('.card__information');
        var productCards = cardInfoEls.length > 0
            ? Array.from(cardInfoEls)
            : Array.from(document.querySelectorAll(COLLECTION_SELECTORS.join(',')));

        if (productCards.length === 0) return;

        productCards.forEach(function (card) {
            var target = getImageTarget(card);

            if (card.matches('.card__information')) {
                var cardLink = card.querySelector('.card__heading a[id^="CardLink-template--"], a[id^="CardLink--"]');
                if (cardLink) {
                    var ids = cardLink.id.split('-');
                    var productId = (ids.length > 1) ? ids[ids.length - 1] : null;
                    var linkHref = cardLink.getAttribute('href') || '';
                    var hrefParts = linkHref.split('/products/');
                    var productHandle = hrefParts.length > 1 ? hrefParts[1].split(/[?#]/)[0] : null;
                    if (productId) addCollectionButton(productId, target, productHandle);
                    else addCollectionBtnFromLink(card, target);
                } else {
                    addCollectionBtnFromLink(card, target);
                }
            } else {
                addCollectionBtnFromLink(card, target);
            }
        });

        var btns = Array.from(document.querySelectorAll('[data-gridwllist]'));
        if (btns.length === 0) return;

        if (!document._wlCollectionClickBound) {
            document._wlCollectionClickBound = true;
            document.addEventListener('click', function (e) {
                var btn = e.target.closest('[data-gridwllist]');
                if (!btn) return;
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                handleCollectionBtnClick(btn);
            }, true); // capture phase — fires before any link default behaviour
        }

        if (h.isLoggedIn || (h.guestWishlistEnabled && h.getGuestUUID())) {
            // Only check buttons injected since the last run so AJAX pagination
            // doesn't re-fetch status for every card already on the page.
            var newBtns = btns.filter(function (btn) {
                return !btn.dataset.wlStatusRequested;
            });
            if (newBtns.length > 0) {
                newBtns.forEach(function (btn) { btn.dataset.wlStatusRequested = 'true'; });
                checkCollectionWishlistStatus(newBtns);
            }
        }
    }

    function addCollectionBtnFromLink(card, target) {
        var link = (card.matches && card.matches('a[href*="/products/"]')) ? card : null;
        if (!link) link = card.querySelector('a[href*="/products/"]');
        if (!link) link = card.closest('a[href*="/products/"]');
        if (!link) {
            var parent = card.closest('.card-wrapper, .card, .grid-item, .product-item');
            if (parent) link = parent.querySelector('a[href*="/products/"]');
        }
        if (!link) return;
        var href = link.getAttribute('href');
        var handle = href.split('/products/')[1];
        if (handle) {
            handle = handle.split(/[?#]/)[0];
            addCollectionButton(null, target || card, handle);
        }
    }

    function addCollectionButton(productId, targetEl, productHandle) {
        if (targetEl.querySelector('[data-gridwllist]')) return null;

        var attributes = {
            'href': 'javascript:void(0)',
            'data-added': 'false',
            'rel': 'nofollow',
            'data-gridwllist': '',
            'data-position': (window.wlCollectionSettings && window.wlCollectionSettings.iconPosition) || 'right'
        };
        if (productId) attributes['data-proID'] = productId;
        if (productHandle) attributes['data-proHandle'] = productHandle;

        var btn = document.createElement('a');
        btn.classList.add('wl-coll-btn', 'heart-wl-animation');
        Object.keys(attributes).forEach(function (key) {
            btn.setAttribute(key, attributes[key]);
        });

        btn.innerHTML =
            '<div style="display: initial;">' +
                '<span class="wl-coll-heart">' +
                    h.getIconSVG(18) +
                '</span>' +
            '</div>';

        var computedPos = window.getComputedStyle(targetEl).position;
        if (computedPos === 'static') {
            targetEl.style.position = 'relative';
        }
        targetEl.insertAdjacentElement('beforeend', btn);

        return btn;
    }

    // =========================================================================
    // Click Handler
    // =========================================================================

    function setCollectionBtnState(btn, added) {
        btn.setAttribute('data-added', added ? 'true' : 'false');
        if (added) btn.classList.add('wl-active');
        else btn.classList.remove('wl-active');
    }

    // Market subfolders (/en, /de) only serve product JSON under the locale root.
    // The primary market stays at /products/{handle}.js.
    function getProductJsUrl(handle) {
        var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
        if (root.charAt(root.length - 1) !== '/') root += '/';
        return root + 'products/' + handle + '.js';
    }

    async function handleCollectionBtnClick(btn) {
        if (h.isGuest && !h.guestWishlistEnabled) { h.showLoginPopup(); return; }

        var productId = btn.getAttribute('data-proID');
        var productHandle = btn.getAttribute('data-proHandle');
        var variantId = btn.getAttribute('data-varID');
        var isAdding = btn.getAttribute('data-added') !== 'true';

        var optimistic = !h.multipleWishlistsEnabled;
        if (optimistic) {
            setCollectionBtnState(btn, isAdding);
        }

        if (!productHandle) {
            productHandle = findHandleFromCard(btn);
            if (productHandle) btn.setAttribute('data-proHandle', productHandle);
        }

        var productData = null;
        if (productHandle && (!productId || !variantId)) {
            try {
                var productRes = await fetch(getProductJsUrl(productHandle));
                if (!productRes.ok) throw new Error('product fetch failed: ' + productRes.status);
                productData = await productRes.json();
                if (!productId) { productId = productData.id; btn.setAttribute('data-proID', productId); }
                if (!variantId) { variantId = productData.variants[0].id; btn.setAttribute('data-varID', variantId); }
            } catch (err) {
                console.error('Error fetching product data:', err);
                if (optimistic) setCollectionBtnState(btn, !isAdding);
                return;
            }
        }

        if (!productId || !variantId) {
            if (optimistic) setCollectionBtnState(btn, !isAdding);
            return;
        }

        if (h.multipleWishlistsEnabled && h.handleMultiWishlistClick) {
            var cachedStatus = getCachedMultiWishlistStatus(btn);
            await h.handleMultiWishlistClick(
                btn,
                parseInt(productId, 10),
                parseInt(variantId, 10),
                productHandle || '',
                cachedStatus
            );
            return;
        }

        var payload = Object.assign(
            { product_id: parseInt(productId), variant_id: parseInt(variantId) },
            h.getIdentityPayload()
        );
        if (isAdding) payload.product_handle = productHandle || '';

        try {
            var data = await window.apiHandlerWishlist(isAdding ? '/add-wishlist' : '/remove-wishlist', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (data && data.success) {
                h.handleGuestResponse(data);
                if (isAdding && h.maybePromptGuestEmail) h.maybePromptGuestEmail();
                if (h.refreshHeaderWishlistCount) {
                    h.refreshHeaderWishlistCount(data);
                }
                if (isAdding && h.notifyWishlistAdded) {
                    h.notifyWishlistAdded({
                        productId: parseInt(productId, 10),
                        variantId: parseInt(variantId, 10),
                        handle: productHandle || '',
                        productJson: productData,
                        btn: btn
                    }, {
                        addedCount: data.added_count != null ? data.added_count : 1,
                        wishlistIds: data.wishlist_ids ? data.wishlist_ids.map(Number) : [],
                        guestUuid: data.guest_uuid || null,
                        message: data.message || ''
                    });
                }
                if (isAdding) h.showToast(window.wishlistPlus.t('extension.toast.added'), '/apps/wishlist', 'added');
                else h.showToast(window.wishlistPlus.t('extension.toast.removed'));
            } else if (optimistic) {
                setCollectionBtnState(btn, !isAdding);
            }
        } catch (err) {
            console.error('Error with collection wishlist operation:', err);
            if (optimistic) setCollectionBtnState(btn, !isAdding);
            if (isAdding && h.toastLimitOrFailed) h.toastLimitOrFailed(err);
        }
    }

    // =========================================================================
    // Helpers
    // =========================================================================

    function findHandleFromCard(btn) {
        var card = btn.closest('.card__information, .product-card, .grid-product__content, .product-item, .card, .grid-item');
        if (!card) return null;
        var link = card.querySelector('a[href*="/products/"]');
        if (!link) return null;
        var handle = link.getAttribute('href').split('/products/')[1];
        return handle ? handle.split(/[?#]/)[0] : null;
    }

    function getCachedMultiWishlistStatus(btn) {
        if (btn.dataset.wlWishlistIds === undefined) {
            return null;
        }

        try {
            return {
                isWishlisted: btn.dataset.wlWishlisted === 'true',
                wishlistIds: JSON.parse(btn.dataset.wlWishlistIds).map(Number)
            };
        } catch (err) {
            return null;
        }
    }

    function cacheMultiWishlistStatus(btn, isWishlisted, wishlistIds, variantId) {
        btn.dataset.wlWishlisted = isWishlisted ? 'true' : 'false';
        btn.dataset.wlWishlistIds = JSON.stringify((wishlistIds || []).map(Number));
        if (variantId) {
            btn.dataset.wlStatusVariant = String(variantId);
        }
    }

    // =========================================================================
    // Status Check
    // =========================================================================

    async function checkCollectionWishlistStatus(btns) {
        var ids = [];
        var handles = [];

        btns.forEach(function (btn) {
            var id = btn.getAttribute('data-proID');
            var handle = btn.getAttribute('data-proHandle');
            if (id) ids.push({ product_id: id });
            if (handle) handles.push({ product_handle: handle });
        });

        if (ids.length === 0 && handles.length === 0) return;

        var requestData = Object.assign({}, h.getIdentityPayload());
        if (ids.length > 0) requestData.ids = ids;
        if (handles.length > 0) requestData.handles = handles;

        try {
            var data = await window.apiHandlerWishlist('/check-collection-wishlist', {
                method: 'POST',
                body: JSON.stringify(requestData)
            });

            if (data && data.success) {
                var wishlistedIds = data.wishlisted_ids || [];
                var wishlistedHandles = data.wishlisted_handles || [];
                var wishlistIdsByProduct = data.wishlist_ids_by_product || {};
                var wishlistIdsByHandle = data.wishlist_ids_by_handle || {};
                var productsByHandle = data.products_by_handle || {};
                var variantsByProduct = data.variants_by_product || {};

                btns.forEach(function (btn) {
                    var id = btn.getAttribute('data-proID');
                    var handle = btn.getAttribute('data-proHandle');

                    // Resolve product/variant from our DB so clicks skip /products/{handle}.js.
                    if (handle && productsByHandle[handle]) {
                        var resolved = productsByHandle[handle];
                        if (!id && resolved.product_id) {
                            id = String(resolved.product_id);
                            btn.setAttribute('data-proID', id);
                        }
                        if (!btn.getAttribute('data-varID') && resolved.variant_id) {
                            btn.setAttribute('data-varID', String(resolved.variant_id));
                        }
                    }

                    if (id && !btn.getAttribute('data-varID') && variantsByProduct[String(id)]) {
                        btn.setAttribute('data-varID', String(variantsByProduct[String(id)]));
                    }

                    var wishlisted = (id && wishlistedIds.includes(parseInt(id, 10))) ||
                                     (handle && wishlistedHandles.includes(handle));

                    btn.setAttribute('data-added', wishlisted ? 'true' : 'false');
                    if (wishlisted) btn.classList.add('wl-active');
                    else btn.classList.remove('wl-active');

                    if (h.multipleWishlistsEnabled) {
                        var listIds = [];
                        if (id && wishlistIdsByProduct[String(id)]) {
                            listIds = wishlistIdsByProduct[String(id)];
                        } else if (handle && wishlistIdsByHandle[handle]) {
                            listIds = wishlistIdsByHandle[handle];
                        }
                        cacheMultiWishlistStatus(
                            btn,
                            wishlisted,
                            wishlisted ? listIds : [],
                            btn.getAttribute('data-varID')
                        );
                    }
                });
            }
        } catch (err) {
            console.error('Error checking collection wishlist status:', err);
        }
    }

    // =========================================================================
    // Re-init on AJAX pagination / infinite scroll
    // =========================================================================
    // Many themes swap the product grid via fetch + history.pushState without a
    // full page load, so buttons injected on the first render disappear with
    // the old grid. Watch for new product cards and re-run the (idempotent)
    // injection when they appear.

    var _gridObserver = null;
    var _gridDebounce = null;

    function containsProductCard(node) {
        if (node.nodeType !== 1 || !node.matches) return false;
        var selectors = '.card__information,' + COLLECTION_SELECTORS.join(',');
        // Ignore our own injected buttons to avoid observer feedback loops.
        if (node.matches('[data-gridwllist], .wl-coll-btn')) return false;
        return node.matches(selectors) || !!(node.querySelector && node.querySelector(selectors));
    }

    function observeCollectionChanges() {
        if (_gridObserver || !document.body) return;

        _gridObserver = new MutationObserver(function (mutations) {
            var hasNewCards = mutations.some(function (m) {
                return Array.prototype.some.call(m.addedNodes, containsProductCard);
            });
            if (!hasNewCards) return;

            clearTimeout(_gridDebounce);
            _gridDebounce = setTimeout(initCollectionButtons, 250);
        });

        _gridObserver.observe(document.body, { childList: true, subtree: true });
    }

    // =========================================================================
    // Initialize with delay (wait for collection products to render)
    // =========================================================================

    function init() {
        initCollectionButtons();
        observeCollectionChanges();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    } // end startCollection
})();

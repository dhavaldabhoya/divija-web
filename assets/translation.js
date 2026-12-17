(function () {
    'use strict';

    var wp = window.wishlistPlus = window.wishlistPlus || {};

    function getNested(obj, path) {
        if (!obj || !path) return undefined;
        return path.split('.').reduce(function (acc, key) {
            return acc && acc[key] !== undefined ? acc[key] : undefined;
        }, obj);
    }

    function resolveLocaleCode(storeLocale, availableCodes) {
        var locale = (storeLocale || 'en').trim();
        var codes = availableCodes || [];
        var lowerLocale = locale.toLowerCase();
        var i;

        for (i = 0; i < codes.length; i++) {
            if (codes[i] === locale) return codes[i];
        }

        for (i = 0; i < codes.length; i++) {
            if (codes[i].toLowerCase() === lowerLocale) return codes[i];
        }

        var base = locale.split('-')[0];
        var lowerBase = base.toLowerCase();

        if (lowerBase === 'pt') {
            if (lowerLocale === 'pt-pt' && codes.indexOf('pt-PT') !== -1) return 'pt-PT';
            if (codes.indexOf('pt-BR') !== -1) return 'pt-BR';
            if (codes.indexOf('pt') !== -1) return 'pt';
        }

        for (i = 0; i < codes.length; i++) {
            if (codes[i] === base) return codes[i];
        }

        for (i = 0; i < codes.length; i++) {
            if (codes[i].split('-')[0].toLowerCase() === lowerBase) return codes[i];
        }

        if (lowerBase === 'zh') {
            if (lowerLocale.indexOf('tw') !== -1 && codes.indexOf('zh-TW') !== -1) return 'zh-TW';
            if (codes.indexOf('zh-CN') !== -1) return 'zh-CN';
        }

        if ((lowerBase === 'no' || lowerBase === 'nb') && codes.indexOf('nb') !== -1) return 'nb';

        return null;
    }

    function resolveLanguage() {
        var data = wp.translations || {};
        var languages = data.languages || {};
        var availableCodes = Object.keys(languages);
        var fallbackCode = data.default_language || 'en';
        var resolvedCode = resolveLocaleCode(wp.storeLocale, availableCodes);
        var englishDefaults = wp.englishDefaults || {};

        wp.languageFallback = languages['en'] || languages[fallbackCode] || englishDefaults;
        wp.language = (resolvedCode && languages[resolvedCode])
            || languages[fallbackCode]
            || wp.languageFallback
            || englishDefaults;
        wp.activeLanguageCode = resolvedCode || fallbackCode;
    }

    wp.t = function (path, vars) {
        var str = getNested(wp.language, path);

        if (str === undefined) {
            str = getNested(wp.languageFallback, path);
        }

        if (str === undefined) {
            str = getNested(wp.englishDefaults, path);
        }

        if (str === undefined) {
            str = path;
        }

        if (vars && typeof str === 'string') {
            Object.keys(vars).forEach(function (key) {
                str = str.replace(new RegExp('\\{' + key + '\\}', 'g'), vars[key]);
            });
        }

        return str;
    };

    wp.whenLanguageReady = function (callback) {
        if (typeof callback !== 'function') return;

        if (wp.t && wp.language) {
            callback();
            return;
        }

        document.addEventListener('wishlistPlus:languageReady', callback, { once: true });
    };

    wp.applyDataI18n = function (root) {
        root = root || document;

        root.querySelectorAll('[data-i18n]').forEach(function (el) {
            var key = el.getAttribute('data-i18n');
            var attr = el.getAttribute('data-i18n-attr');

            if (attr) {
                el.setAttribute(attr, wp.t(key));
            } else if (el.children.length > 0) {
                // Keep nested markup (e.g. heart icon + label) — only translate text leaves.
                var textTarget = el.querySelector('.wl-sfl-label, .wl-btn-title');
                if (textTarget && textTarget.children.length === 0) {
                    textTarget.textContent = wp.t(key);
                }
            } else {
                el.textContent = wp.t(key);
            }
        });

        root.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
            el.setAttribute('placeholder', wp.t(el.getAttribute('data-i18n-placeholder')));
        });
    };

    resolveLanguage();
    wp.applyDataI18n(document);
    document.dispatchEvent(new CustomEvent('wishlistPlus:languageReady'));
})();

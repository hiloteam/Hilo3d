import { setupGallery } from './gallery';
import { setupSimulation } from './shader/playback';

function setupLanguage(): void {
    const switcher = document.querySelector<HTMLDetailsElement>('.languages');
    if (!switcher) return;

    // English lives in the HTML so the whole page and its links work without scripting.
    const labels = Array.from(document.querySelectorAll<HTMLElement>('[data-zh]'), element => {
        const attribute = ['aria-label', 'alt'].find(name => element.hasAttribute(name));
        return {
            element,
            attribute,
            en: attribute ? (element.getAttribute(attribute) ?? '') : element.textContent,
            zh: element.dataset['zh'] ?? '',
            href: element.getAttribute('href')
        };
    });
    const buttons = switcher.querySelectorAll('button');
    const key = 'hilo3d.language';
    const apply = (chinese: boolean): void => {
        document.documentElement.lang = chinese ? 'zh-CN' : 'en';
        for (const { element, attribute, en, zh, href } of labels) {
            const text = chinese ? zh : en;
            if (attribute) element.setAttribute(attribute, text);
            else element.textContent = text;
            if (href && element.dataset['zhHref']) {
                element.setAttribute('href', chinese ? element.dataset['zhHref'] : href);
            }
        }
        for (const button of buttons) {
            button.setAttribute(
                'aria-pressed',
                String(button.lang === document.documentElement.lang)
            );
        }
    };
    let language = document.documentElement.lang;
    try {
        language = localStorage.getItem(key) ?? language;
    } catch {
        // Storage is optional in private browsing and embedded previews.
    }
    apply(language.startsWith('zh'));
    switcher.hidden = false;
    for (const button of buttons) {
        button.addEventListener('click', () => {
            apply(button.lang === 'zh-CN');
            switcher.open = false;
            switcher.querySelector('summary')?.focus();
            try {
                localStorage.setItem(key, button.lang);
            } catch {
                // The current page still uses the requested language.
            }
        });
    }
}

function setupNavigation(): void {
    const header = document.querySelector('header');
    const toggle = header?.querySelector<HTMLButtonElement>('.menu-toggle');
    const navigation = header?.querySelector('nav');
    if (!header || !toggle || !navigation) return;

    const menus = header.querySelectorAll('details');
    const setOpen = (open: boolean): void => {
        toggle.setAttribute('aria-expanded', String(open));
    };
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
        setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    });
    const closeOutside = (event: Event): void => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const followLink = event.type === 'click' && target.closest('a');
        for (const menu of menus) {
            if (!menu.contains(target) || followLink) menu.open = false;
        }
        if ((!navigation.contains(target) && !toggle.contains(target)) || followLink) {
            setOpen(false);
        }
    };
    document.addEventListener('click', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        const menu = header.querySelector<HTMLDetailsElement>('details[open]');
        if (menu) {
            menu.open = false;
            menu.querySelector('summary')?.focus();
        } else if (toggle.getAttribute('aria-expanded') === 'true') {
            setOpen(false);
            toggle.focus();
        }
    });

    const links = navigation.querySelectorAll<HTMLAnchorElement>('a[href^="#"]');
    const observer = new IntersectionObserver(
        entries => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                for (const link of links) {
                    if (link.hash === `#${entry.target.id}`)
                        link.setAttribute('aria-current', 'location');
                    else link.removeAttribute('aria-current');
                }
            }
        },
        { rootMargin: '-24% 0px -75% 0px' }
    );
    for (const section of document.querySelectorAll('main > section')) observer.observe(section);
}

function setupInstall(): void {
    const button = document.querySelector<HTMLButtonElement>('.copy-command');
    const command = document.querySelector('.command code');
    const statuses = document.querySelectorAll<HTMLElement>('.installer [role="status"] span');
    if (!button || !command) return;

    let timer: number;
    const show = (index: number): void => {
        statuses.forEach((message, i) => {
            message.hidden = i !== index;
        });
    };
    button.hidden = false;
    button.addEventListener('click', () => {
        const copy = async (): Promise<void> => {
            try {
                await navigator.clipboard.writeText(command.textContent);
                show(1);
            } catch {
                window.getSelection()?.selectAllChildren(command);
                show(2);
            }
            clearTimeout(timer);
            timer = window.setTimeout(() => {
                show(0);
            }, 3200);
        };
        void copy();
    });
}

function setupComparisons(): void {
    for (const slider of document.querySelectorAll<HTMLInputElement>(
        '.study input[type="range"]'
    )) {
        const frame = slider.closest('figure');
        if (!frame) continue;
        const update = (): void => {
            frame.style.setProperty('--split', `${slider.value}%`);
        };
        slider.hidden = false;
        slider.addEventListener('input', update);
        update();
    }
}

setupLanguage();
setupComparisons();
setupNavigation();
setupGallery();
setupInstall();
setupSimulation();

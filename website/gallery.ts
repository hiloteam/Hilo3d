/** Only request a clip when a visitor opens its player. */
export function setupGallery(): void {
    const viewer = document.querySelector<HTMLDialogElement>('.viewer');
    const title = viewer?.querySelector('h2');
    const video = viewer?.querySelector('video');
    const fallback = viewer?.querySelector<HTMLAnchorElement>('.video-fallback');
    if (!viewer || !title || !video || !fallback) return;

    video.addEventListener('error', () => {
        if (video.hidden) return;
        fallback.href = video.src;
        fallback.hidden = false;
    });
    for (const link of document.querySelectorAll<HTMLAnchorElement>('.product')) {
        link.addEventListener('click', event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            title.textContent = link.querySelector('h3')?.textContent ?? '';
            video.poster = link.querySelector('img')?.src ?? '';
            video.src = link.href;
            video.hidden = false;
            viewer.showModal();
        });
    }
    viewer.addEventListener('click', event => {
        if (event.target === viewer) viewer.close();
    });
    viewer.addEventListener('close', () => {
        fallback.hidden = true;
        if (video.hidden) return;
        video.pause();
        video.removeAttribute('src');
        video.load();
        video.hidden = true;
    });
}

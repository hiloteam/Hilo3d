const quality = document.querySelector<HTMLSelectElement>('#quality');
if (quality) {
    const url = new URL(location.href);
    quality.value = url.searchParams.get('quality') ?? '';
    quality.addEventListener('change', () => {
        if (quality.value) url.searchParams.set('quality', quality.value);
        else url.searchParams.delete('quality');
        location.assign(url);
    });
}

import {
    bindGameAction,
    clearTouchActions,
    gameActionKey,
    gameActions,
    setTouchAction
} from '../game-input';

const controls = document.querySelector<HTMLDetailsElement>('#game-controls');
if (controls) {
    const labels = { left: 'Move left', right: 'Move right', open: 'Open', travel: 'Travel' };
    for (const action of gameActions) {
        const button = document.createElement('button');
        button.textContent = labels[action];
        button.addEventListener('pointerdown', event => {
            event.preventDefault();
            button.setPointerCapture(event.pointerId);
            setTouchAction(event.pointerId, action);
        });
        button.addEventListener('lostpointercapture', event => {
            setTouchAction(event.pointerId, null);
        });
        controls.querySelector('.action-buttons')?.append(button);
        const label = document.createElement('label');
        label.textContent = labels[action];
        const select = document.createElement('select');
        select.dataset['binding'] = action;
        for (const key of [
            'ArrowLeft',
            'ArrowRight',
            'ArrowUp',
            'ArrowDown',
            'Space',
            ...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')
        ])
            select.add(new Option(key, key));
        select.value = gameActionKey(action);
        select.addEventListener('change', () => {
            bindGameAction(action, select.value);
            for (const name of gameActions) {
                const field = controls.querySelector<HTMLSelectElement>(`[data-binding="${name}"]`);
                if (field) field.value = gameActionKey(name);
            }
        });
        label.append(select);
        controls.querySelector('.action-bindings')?.append(label);
    }
    window.addEventListener('blur', clearTouchActions);
    window.addEventListener('pagehide', clearTouchActions);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) clearTouchActions();
    });
}

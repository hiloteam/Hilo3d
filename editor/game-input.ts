/** Digital actions sampled once per script update. Keyboard bindings can be edited in the Player. */
export const gameActions = ['left', 'right', 'open', 'travel'] as const;
export type GameAction = (typeof gameActions)[number];
export type ActionState = Record<GameAction, boolean>;
const defaults: Record<GameAction, string> = {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    open: 'Space',
    travel: 'e'
};
const bindings = { ...defaults };
const pointers = new Map<number, GameAction>();

export function bindGameAction(action: GameAction, key: string): void {
    if (!/^(?:[a-z0-9]|Arrow(?:Up|Down|Left|Right)|Space)$/u.test(key))
        throw new Error('Unsupported action key');
    const other = gameActions.find(name => name !== action && bindings[name] === key);
    if (other) bindings[other] = bindings[action];
    bindings[action] = key;
}
export function gameActionKey(action: GameAction): string {
    return bindings[action];
}
export function setTouchAction(pointerId: number, action: GameAction | null): void {
    if (action === null) pointers.delete(pointerId);
    else pointers.set(pointerId, action);
}
export function clearTouchActions(): void {
    pointers.clear();
}

export function sampleGameActions(
    keys: readonly string[],
    pad?: Pick<Gamepad, 'axes' | 'buttons'>
): ActionState {
    const state = {
        left:
            keys.includes(bindings.left) ||
            (pad?.axes[0] ?? 0) < -0.35 ||
            pad?.buttons[14]?.pressed === true,
        right:
            keys.includes(bindings.right) ||
            (pad?.axes[0] ?? 0) > 0.35 ||
            pad?.buttons[15]?.pressed === true,
        open: keys.includes(bindings.open) || pad?.buttons[0]?.pressed === true,
        travel: keys.includes(bindings.travel) || pad?.buttons[1]?.pressed === true
    };
    for (const action of pointers.values()) state[action] = true;
    return state;
}
export function connectedGamepad(): Gamepad | undefined {
    try {
        for (const pad of navigator.getGamepads())
            if (pad?.connected && pad.mapping === 'standard') return pad;
        return undefined;
    } catch {
        return undefined;
    } // Embedding policies can restrict the Gamepad API.
}

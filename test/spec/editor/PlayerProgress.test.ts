import { describe, expect, it } from 'vitest';
import { createLanternPassage } from '../../../editor/lantern-passage';
import { PlayerProgress } from '../../../editor/player-progress';
import {
    sampleGameActions,
    bindGameAction,
    setTouchAction,
    clearTouchActions
} from '../../../editor/game-input';

describe('gameplay checkpoints and inputs', () => {
    it('round-trips an opened gate without modifying the editable scene; resetting one cell retains the other', () => {
        const project = createLanternPassage();
        const progress = new PlayerProgress(project.id, 1, localStorage);
        const original = project.scenes['scene-main']?.nodes['gate']?.transform;
        if (!original) throw new Error('Missing gate');
        const open = structuredClone(original);
        open.position.y = 3.6;
        progress.saveScene(project, { gate: open });
        const court = { ...project, activeSceneId: 'courtyard' };
        progress.enter('courtyard');
        const restored = new PlayerProgress(project.id, 1, localStorage);
        expect(restored.activeSceneId).toBe('courtyard');
        expect(
            restored.restoreScene(project).scenes['scene-main']?.nodes['gate']?.transform.position.y
        ).toBe(3.6);
        expect(original.position.y).toBe(1);
        expect(restored.restoreScene(court)).toBe(court);
        restored.resetScene('scene-main');
        expect(restored.restoreScene(project)).toBe(project);
        expect(new PlayerProgress(project.id, 2, localStorage).activeSceneId).toBeNull();
    });
    it('rejects invalid poses without replacing the previous durable save', () => {
        const project = createLanternPassage();
        const progress = new PlayerProgress(project.id, 1, localStorage);
        progress.enter('courtyard');
        const pose = structuredClone(project.scenes['scene-main']?.nodes['gate']?.transform);
        if (!pose) throw new Error('Missing gate');
        pose.position.x = Infinity;
        expect(() => {
            progress.saveScene(project, { gate: pose });
        }).toThrow();
        expect(new PlayerProgress(project.id, 1, localStorage).activeSceneId).toBe('courtyard');
    });
    it('keeps a newer durable save when a stale tab tries to write', () => {
        const project = createLanternPassage();
        const first = new PlayerProgress(project.id, 1, localStorage);
        const stale = new PlayerProgress(project.id, 1, localStorage);
        first.enter('courtyard');
        expect(() => {
            stale.enter('scene-main');
        }).toThrow(/another tab/u);
        expect(new PlayerProgress(project.id, 1, localStorage).activeSceneId).toBe('courtyard');
    });
    it('maps a standard gamepad stick, D-pad and face buttons independently', () => {
        const buttons = Array.from({ length: 16 }, (_, i) => ({
            pressed: [0, 15].includes(i),
            touched: false,
            value: 0
        }));
        const state = sampleGameActions([], { axes: [-0.12], buttons });
        expect(state).toEqual({ left: false, right: true, open: true, travel: false });
        expect(sampleGameActions([], { axes: [-0.8], buttons: [] }).left).toBe(true);
    });
    it('samples the edited keyboard map and simultaneous touch actions at a tick', () => {
        bindGameAction('right', 'd');
        try {
            setTouchAction(3, 'open');
            setTouchAction(4, 'travel');
            expect(sampleGameActions(['d'])).toEqual({
                left: false,
                right: true,
                open: true,
                travel: true
            });
            setTouchAction(3, null);
            expect(sampleGameActions(['ArrowRight']).right).toBe(false);
            expect(sampleGameActions([]).open).toBe(false);
        } finally {
            clearTouchActions();
            bindGameAction('right', 'ArrowRight');
        }
    });
});

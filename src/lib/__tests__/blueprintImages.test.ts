import { describe, expect, it } from 'vitest';
import { autoPick, pickOptions } from '../blueprintImages';
import type { ImageOwner, ImageRecord, StoredAnchor } from '../../types/project';

const a = (id: string, name: string, category: StoredAnchor['category']): StoredAnchor => ({ id, name, category, prompt: '', projectId: 'p', order: 0 });
const anchors = [a('character', 'Dev', 'character'), a('hero', 'Ann', 'character'), a('room', 'Apartment Room', 'environment'), a('lantern', 'Prop: Lantern', 'prop')];
const rec = {} as ImageRecord;
const images = new Map<ImageOwner, ImageRecord>([['anchor:character', rec], ['sheet:character', rec], ['anchor:room', rec], ['anchor:lantern', rec], ['scene:8', rec]]);

describe('pickOptions', () => {
  it('offers places and this scene\'s storyboard frame for the scene slot', () => {
    expect(pickOptions('scene', anchors, 8, images).map((o) => o.label)).toEqual(['Apartment Room', 'Storyboard frame for scene 8']);
    expect(pickOptions('scene', anchors, 9, images).map((o) => o.label)).toEqual(['Apartment Room']);
  });
  it('offers character anchors and their sheets, only those that have an image', () => {
    expect(pickOptions('character', anchors, 8, images).map((o) => o.owner)).toEqual(['anchor:character', 'sheet:character']);
  });
  it('offers props for a prop slot', () => {
    expect(pickOptions('prop', anchors, 8, images).map((o) => o.label)).toEqual(['Prop: Lantern']);
  });
});

describe('autoPick', () => {
  it('matches the slot name to an anchor name, ignoring case and a "Prop:" prefix', () => {
    expect(autoPick('dev', pickOptions('character', anchors, 8, images))?.owner).toBe('anchor:character');
    expect(autoPick('Lantern', pickOptions('prop', anchors, 8, images))?.owner).toBe('anchor:lantern');
    expect(autoPick('Room', pickOptions('scene', anchors, 8, images))?.owner).toBe('anchor:room');
  });
  it('never guesses a sheet or the storyboard frame, and says nothing when nothing fits', () => {
    expect(autoPick('Frame', pickOptions('scene', anchors, 8, images))).toBeUndefined();
    expect(autoPick('Zed', pickOptions('character', anchors, 8, images))).toBeUndefined();
    expect(autoPick('', pickOptions('character', anchors, 8, images))).toBeUndefined();
  });
});

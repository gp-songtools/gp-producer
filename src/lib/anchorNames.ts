import type { AnchorCategory, Staging } from '../types/blueprint';

type Anchor = { name: string; category: AnchorCategory };

/** Words that only say what kind of anchor it is ("Character: Dev", "Prop: Lantern"), never the name. */
const GENERIC = new Set(['character', 'characters', 'environment', 'env', 'place', 'location', 'setting', 'scene', 'prop', 'props', 'room']);

/**
 * The short name an anchor goes by in Flow and in the image slots: "Character: Dev" and "Dev: the tired man" are both "Dev",
 * "Prop: Lantern" is "Lantern", "Room" stays "Room".
 */
export function flowName(anchorName: string): string {
  const [head, ...rest] = anchorName.split(':');
  const tail = rest.join(':').trim();
  const pick = tail && GENERIC.has(head.trim().toLowerCase()) ? tail : head.trim();
  return pick.replace(/@/g, '').trim();
}

const mentions = (text: string, name: string) => {
  const n = name.toLowerCase().replace(/[^a-z0-9 ]/g, '');
  return !!n && new RegExp(`\\b${n.replace(/ /g, '\\s+')}\\b`, 'i').test(text);
};

/**
 * The scene's image names filled in from the anchors attached to the scene, where nothing was typed yet:
 * - the scene image from the one place anchor (if there is exactly one);
 * - each figure from the character anchor its words name (who, what it becomes, its motion), or, for a lone unnamed figure, the one character left;
 * - each object from a prop anchor its name or what it becomes names.
 * A name already typed is never changed, and no anchor is used twice. Returns the same object when nothing changes.
 */
export function fillImageNames(st: Staging, sceneAnchors: Anchor[]): Staging {
  let changed = false;
  const places = sceneAnchors.filter((a) => a.category === 'environment');
  let sceneAsset = st.sceneAsset;
  if (!sceneAsset?.trim() && places.length === 1) {
    sceneAsset = flowName(places[0].name);
    changed = true;
  }

  const taken = new Set(st.characters.map((c) => (c.asset ?? '').replace(/@/g, '').trim().toLowerCase()).filter(Boolean));
  const free = () => sceneAnchors.filter((a) => a.category === 'character' && !taken.has(flowName(a.name).toLowerCase()));
  const characters = st.characters.map((c) => {
    if (c.asset?.trim() || !c.who.trim()) return c;
    const hit = free().find((a) => mentions(`${c.who} ${c.becomes} ${c.motion}`, flowName(a.name)));
    if (!hit) return c;
    taken.add(flowName(hit.name).toLowerCase());
    changed = true;
    return { ...c, asset: flowName(hit.name) };
  });
  const unnamed = characters.filter((c) => c.who.trim() && !c.asset?.trim());
  const left = free();
  if (unnamed.length === 1 && left.length === 1) {
    const i = characters.indexOf(unnamed[0]);
    characters[i] = { ...characters[i], asset: flowName(left[0].name) };
    changed = true;
  }

  let layout = st.layout;
  if (layout) {
    const props = sceneAnchors.filter((a) => a.category === 'prop');
    const used = new Set(layout.objects.map((o) => (o.asset ?? '').replace(/@/g, '').toLowerCase()).filter(Boolean));
    const objects = layout.objects.map((o) => {
      if (o.asset?.trim()) return o;
      const hit = props.find((a) => !used.has(flowName(a.name).toLowerCase()) && mentions(`${o.name} ${o.becomes}`, flowName(a.name)));
      if (!hit) return o;
      used.add(flowName(hit.name).toLowerCase());
      changed = true;
      return { ...o, asset: flowName(hit.name) };
    });
    if (objects.some((o, i) => o !== layout!.objects[i])) layout = { ...layout, objects };
  }

  return changed ? { ...st, sceneAsset, characters, layout } : st;
}

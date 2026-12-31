type Tree = {
  removeChild<T extends Node>(child: T): T;
  insertBefore<T extends Node>(node: T, next: Node | null): T;
};

/**
 * A browser's translator takes each piece of text out of the page and puts a <font> with the
 * translation in its place. React goes on changing the piece it knows, which nobody sees: the next
 * question kept the words of the last one. Removing that piece fails, and the page with it. This
 * remembers which box stands for which text. A text that changes comes back, to be translated again.
 */
export function followTranslator(tree: Tree) {
  const boxes = new WeakMap<Node, Element>();
  const { removeChild, insertBefore } = tree;
  const changes = new MutationObserver(records => {
    for (const { target } of records) {
      const box = boxes.get(target);
      boxes.delete(target);
      if (target instanceof Text && box?.isConnected) box.replaceWith(target);
    }
  });
  const swaps = new MutationObserver(records => {
    for (const { removedNodes, addedNodes, previousSibling, nextSibling } of records)
      for (const text of removedNodes) {
        if (!(text instanceof Text) || text.isConnected) continue;
        for (const box of [...addedNodes, previousSibling, nextSibling]) {
          if (!(box instanceof HTMLElement) || box.localName !== 'font') continue;
          boxes.set(text, box);
          changes.observe(text, { characterData: true });
          break;
        }
      }
  });
  /** The box in this parent that a text React still counts on was swapped for. */
  function standIn(parent: Node, child: Node | null) {
    const box = child && child.parentNode !== parent ? boxes.get(child) : undefined;
    return box?.parentNode === parent ? box : undefined;
  }
  tree.removeChild = function <T extends Node>(this: Node, child: T) {
    removeChild.call(this, standIn(this, child) ?? child);
    return child;
  };
  tree.insertBefore = function <T extends Node>(this: Node, node: T, next: Node | null) {
    insertBefore.call(this, node, standIn(this, next) ?? next);
    return node;
  };
  swaps.observe(document.body, { childList: true, subtree: true });
}

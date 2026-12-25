import { eslintCompatPlugin } from '@oxlint/plugins';

/** Keystone's own lint rules. `anti-slop` beside it is a copy of someone else's, so ours are kept apart. */
export default eslintCompatPlugin({
  meta: { name: 'keystone' },
  rules: {
    /** An HTML element's `title` is the browser's own tooltip. A component's `title`, such as a dialog's, is a heading. */
    'no-browser-tooltip': {
      createOnce(context) {
        return {
          JSXAttribute(node) {
            const element = node.parent;

            if (node.name.type !== 'JSXIdentifier' || node.name.name !== 'title' || element.type !== 'JSXOpeningElement') return;

            if (element.name.type === 'JSXIdentifier' && /^[a-z]/.test(element.name.name) && element.name.name !== 'iframe') {
              context.report({ node, message: "Use Tip (@keystone/ui) in place of the browser's own tooltip (docs/adr/0089)." });
            }
          },
        };
      },
    },
  },
});

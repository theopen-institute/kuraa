// Frozen (0434 §7): a page half built against page-kit 1 (kuraa.page 6.0, shell.surfaces 1.2), as an author from
// elsewhere builds one, before the editor's view left shell.surfaces for kuraa.prosemirror (0434 §5); its build (built/)
// committed and never made again, and run against today's page by component-test's frozen.test.ts. Two surfaces that
// read ProseMirror's view through their frame alone: one beside the document (`frame.document.view()`), one over an
// editor (`frame.editor`), each drawing the text it sees.
import { contribute, definePage, SHELL_SURFACES } from '@kuraa-writer/page-kit';

export default definePage('frozen.surfaces', () => ({
  contributes: [
    contribute(SHELL_SURFACES, {
      id: 'frozen.surfaces',
      label: 'Frozen beside',
      place: { region: 'beside' },
      about: 'document',
      mount(element, frame) {
        const draw = () => {
          const view = frame.document?.view() ?? null;
          element.textContent = `Beside: ${view ? view.state.doc.textContent : 'none'}`;
        };
        draw();
        const stop = frame.document?.onChange(draw);
        return () => {
          stop?.();
          element.textContent = '';
        };
      },
    }),
    contribute(SHELL_SURFACES, {
      id: 'frozen.surfaces.over',
      label: 'Frozen over the editor',
      place: { layer: 'over-editor' },
      mount(element, frame) {
        element.textContent = `Over: ${frame.editor ? frame.editor.state.doc.textContent : 'none'}`;
      },
    }),
  ],
}));

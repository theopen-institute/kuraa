// Its page part (kuraa.page 6.0): a folder kept in order, its new documents made in it, through the page's files.
import { definePage } from '@kuraa-writer/page-kit';

export default definePage('acme.page', (ctx) => {
  const stop = ctx.files.onChange(() => {
    void ctx.files.create('Inbox');
    void ctx.files.place('Inbox/a.md', 'Inbox', ['a.md']);
  });
  return { close: stop };
});

// Blocks written as chunks (Quarto's, R Markdown's) given to Pandoc as blocks of code (1158).
import { describe, expect, it } from 'vitest';
import { chunksAsClasses } from '../src/drawings.js';

describe('chunks as Pandoc reads them', () => {
  it('are blocks of code in their language, without the options at their top', () => {
    expect(chunksAsClasses('```{r plot, echo=FALSE}\n#| fig-cap: "Tides"\n#| echo: false\nplot(x)\n#| kept\n```\n\n> ```{python}\n> x\n> ```')).toBe('```{.r}\nplot(x)\n#| kept\n```\n\n> ```{.python}\n> x\n> ```');
  });
  it('leave what is no chunk: a class, raw text, a chunk shown in another block', () => {
    for (const text of ['```{.r}\nx\n```', '```{=html}\n<b>\n```', '````\n```{r}\n#| a: b\n```\n````', '```r\n#| a: b\n```']) expect(chunksAsClasses(text)).toBe(text);
  });
  it('keep the text of a block drawn, which its drawing is found by', () => {
    const d = [{ language: 'mermaid', text: '', file: 'a.svg' }];
    expect(chunksAsClasses('```{mermaid}\n%%| fig-cap: A\ngraph TD\n```', d)).toBe('```{.mermaid}\n%%| fig-cap: A\ngraph TD\n```');
  });
});

// The Pandoc Lua filters engine-r's pandoc runs (0182, 0196 step 12): links a host resolved, and blocks' drawings, done
// as pandoc.wasm's render does them, for R Markdown rendered through rmarkdown. Engine-r's since 0326 (run-kit's before).
import type { RenderDrawing, RenderLinks } from '@kuraa-writer/run-kit';

/** A string as Lua writes one: in double quotes, its backslashes, quotes and control characters escaped. */
function luaString(s: string): string {
  return `"${s.replace(/[\\"]/g, (c) => `\\${c}`).replace(/[\u0000-\u001f\u007f]/g, (c) => `\\${c.charCodeAt(0)}`)}"`;
}

/**
 * Links a host resolved (RenderLinks), as a pandoc Lua filter that does what pandoc.wasm's render does with them
 * (0182): for renderers whose pandoc runs elsewhere (R Markdown, through rmarkdown). A link whose address is one of
 * them goes where it says, or is its words alone; one whose words are its address reads as the text given; an
 * autolink pandoc read as raw HTML (`<doc:…>`, a scheme it does not know) as the link it is.
 */
export function linksLuaFilter(links: RenderLinks): string {
  const entries = Object.entries(links).map(([href, l]) => `  [${luaString(href)}] = { to = ${l.to === null ? 'nil' : luaString(l.to)}, text = ${l.text === null ? 'nil' : luaString(l.text)} },`);
  return `-- Links resolved by Kuraa for this render (0182).
local links = {
${entries.join('\n')}
}

local function words(text)
  local out = {}
  for w in text:gmatch('%S+') do
    if #out > 0 then out[#out + 1] = pandoc.Space() end
    out[#out + 1] = pandoc.Str(w)
  end
  return out
end

local function resolved(target, content)
  local to = links[target]
  if not to then return nil end
  if to.text and pandoc.utils.stringify(content) == target then content = words(to.text) end
  if not to.to then return content end
  return pandoc.Link(content, to.to)
end

function Link(el)
  if not links[el.target] then return nil end
  local out = resolved(el.target, el.content)
  if out and out.t == 'Link' then
    el.content = out.content
    el.target = out.target
    return el
  end
  return out
end

function RawInline(el)
  if el.format ~= 'html' then return nil end
  local href = el.text:match('^<([^<>%s]+)>$')
  if not href or not links[href] then return nil end
  return resolved(href, { pandoc.Str(href) })
end
`;
}

/**
 * Drawings (RenderDrawing), as a pandoc Lua filter that does what pandoc.wasm's render does with them: for renderers
 * whose pandoc runs elsewhere (R Markdown, through rmarkdown). The render's scratch, where the drawings are, is the
 * environment's `KURAA_SCRATCH` as that pandoc sees it (its working folder, without it). A code block of a language
 * and text given is the drawing, as an image in a paragraph of its own.
 */
export function drawingsLuaFilter(drawings: RenderDrawing[]): string {
  const entries = drawings.map((d) => `  [${luaString(`${d.language}\n${d.text}`)}] = ${luaString(d.file)},`);
  return `-- Blocks drawn by block renderers, kept by Kuraa for this render (0196, step 12).
local drawings = {
${entries.join('\n')}
}
local scratch = os.getenv('KURAA_SCRATCH')

function CodeBlock(el)
  local language = el.classes[1]
  if not language then return nil end
  local text = el.text:gsub('\\r\\n?', '\\n'):gsub('%s+$', '')
  local file = drawings[language:lower() .. '\\n' .. text]
  if not file then return nil end
  if scratch and scratch ~= '' then file = scratch:gsub('/$', '') .. '/' .. file end
  return pandoc.Para({ pandoc.Image({}, file, '', { class = 'kuraa-drawing' }) })
end
`;
}

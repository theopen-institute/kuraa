// A pandoc Lua filter for rendering a workspace's documents outside Kuraa (0182): pandoc or Quarto, given it, finds
// the workspace the document is in, reads its documents' ids and titles from their headers, and makes each link to a
// document by its id a link to that document's file, relative to the one rendered (Quarto takes such a link to the
// page it makes), its words the document's title where they were its id; one not found, its words alone.
//
//   pandoc --lua-filter=kuraa-links.lua notes/day.md -o day.html
//   quarto render notes/day.md --lua-filter kuraa-links.lua   (or `filters: [kuraa-links.lua]` in _quarto.yml)
export const OUTSIDE_FILTER_NAME = 'kuraa-links.lua';

export const OUTSIDE_FILTER = `-- Links between documents, as Kuraa writes them (decision 0182): a link to a document by the id its
-- header carries, [doc:k7f3q2](doc:k7f3q2) or [words](doc:k7f3q2), made a link to that document's file,
-- relative to the one rendered; where its words were its id, its title. Run with pandoc 2.19 or later:
--
--   pandoc --lua-filter=kuraa-links.lua notes/day.md -o day.html

local path = pandoc.path
local DOCUMENT = { ['.md'] = true, ['.markdown'] = true, ['.rmd'] = true, ['.qmd'] = true }

local function exists(file)
  local f = io.open(file, 'r')
  if f then f:close() return true end
  return false
end

-- The workspace: from the document's folder up to the one holding .git or .kuraa; else the document's folder.
local function workspace(from)
  local dir = from
  while true do
    if exists(path.join({ dir, '.git', 'HEAD' })) or exists(path.join({ dir, '.kuraa', 'workspace.json' })) then return dir end
    local up = path.directory(dir)
    if up == dir or up == '' then return from end
    dir = up
  end
end

-- A header's id and title, read as plain lines (no YAML library in pandoc's Lua).
local function header(file)
  local f = io.open(file, 'r')
  if not f then return nil end
  local text = (f:read(65536) or ''):gsub('^\\239\\187\\191', '')
  f:close()
  local yaml = text:match('^%-%-%-[ \\t]*\\r?\\n(.-)\\r?\\n[%-%.][%-%.][%-%.]')
  if not yaml then return nil end
  -- The id by its field's name now (kuraa-document-id), else by its name before decision 0203 (document-id).
  local id, former, title
  for line in (yaml .. '\\n'):gmatch('([^\\r\\n]*)\\r?\\n') do
    id = id or line:match('^kuraa%-document%-id:%s*["\\']?([%w_%-]+)["\\']?%s*$')
    former = former or line:match('^document%-id:%s*["\\']?([%w_%-]+)["\\']?%s*$')
    local t = line:match('^title:%s*(.-)%s*$')
    if t and not title then title = t:gsub('^"(.*)"$', '%1'):gsub("^'(.*)'$", '%1') end
  end
  return id or former, title
end

-- Every document of the workspace, by the id it carries: its file and title.
local function documents(root)
  local found = {}
  local function walk(dir)
    local ok, names = pcall(pandoc.system.list_directory, dir)
    if not ok then return end
    for _, name in ipairs(names) do
      if name:sub(1, 1) ~= '.' and not name:match('%.files$') then
        local full = path.join({ dir, name })
        local _, ext = path.split_extension(name)
        if DOCUMENT[(ext or ''):lower()] then
          local id, title = header(full)
          if id and not found[id] then found[id] = { file = full, title = title } end
        else
          walk(full)
        end
      end
    end
  end
  walk(root)
  return found
end

local input = (PANDOC_STATE.input_files or {})[1]
local here = input and path.directory(path.normalize(input)) or '.'
local docs = nil

local function words(text)
  local out = {}
  for w in text:gmatch('%S+') do
    if #out > 0 then out[#out + 1] = pandoc.Space() end
    out[#out + 1] = pandoc.Str(w)
  end
  return out
end

local function resolved(target, content)
  local id, anchor = target:match('^doc:([%w_%-]+)#?([^#]*)$')
  if not id then return nil end
  docs = docs or documents(workspace(here))
  local doc = docs[id]
  if pandoc.utils.stringify(content) == target and doc then content = words(doc.title or path.filename(doc.file)) end
  if not doc then return content end
  -- Up (..) where it must: a document in another folder.
  return pandoc.Link(content, path.make_relative(doc.file, here, true) .. (anchor ~= '' and ('#' .. anchor) or ''))
end

function Link(el)
  local out = resolved(el.target, el.content)
  if out == nil then return nil end
  if out.t == 'Link' then
    el.content = out.content
    el.target = out.target
    return el
  end
  return out
end

-- <doc:k7f3q2>, as Kuraa wrote it before: raw HTML to pandoc, which knows no doc: scheme.
function RawInline(el)
  if el.format ~= 'html' then return nil end
  local href = el.text:match('^<(doc:[%w_%-]+#?[^#<>%s]*)>$')
  if not href then return nil end
  return resolved(href, { pandoc.Str(href) })
end
`;

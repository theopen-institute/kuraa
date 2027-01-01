---
status: done
area: components
---
# 0591 · Templates and shapes joined: a draft begun from its shape, a shape chosen as a template is, templates set aside

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

Joins [0211](0211-templates.md) (templates: the text a document starts from) and [0586](0586-shapes.md) (shapes: what a
kind of document must hold), which 0586 §8 meant to join (*"a template may name the shape it is of, so New from
template… still checks what it makes"*) and which were built apart.

**Status: decided; built.**

> The owner (2026-12-10): *"Does Kuraa currently have a "template" concept? I thought I remember adding one. Do
> templates and shapes serve a redundant purpose? Could the template functionality be folded under shapes?"* Of the
> answer (they overlap only where a document is made: keep both, join them there, and set templates aside from the
> documents of their shape): *"yes, write the decision record, then implement it"*.

## Why not one thing

They meet only where a document begins. A template is text: prose, instructions to the writer, example passages,
optional sections, a label and status, written and kept as any document is, used once and then forgotten by what was
made from it, several to a kind (two interview protocols), and most of them of no shape at all (a letter, a scene). A
shape is rules, said in YAML, holding for a document's whole life, one to a kind, and what it begins a document with is
only what it requires, empty. Folding templates into shapes (a shape with a `starter:` text, the templates folder gone)
would put prose in YAML or a shape pointing at a document, lose Save as template, and still want several starts for one
shape. So both stay, and three things join them.

## 1. A draft begins with its shape, where its folder names no template

Built apart, a shape written in a workspace could make no document: only Khaani's ＋ began one from its shape. A
questionnaire applying to a folder (`applies: { folder: Visits }`) left New document there blank.

- **The draft's text is one answer** (`kuraa.draft-text`, a slot, 0417 §7), and Templates gives it. Where the folder
  names a template, the draft begins with it, as before; where it names a shape (§2), with that shape; where it names
  neither, Templates asks Shapes what a draft there begins with, and the draft begins with that.
- **Shapes answers from the shapes that apply to a draft by where it is**: by its folder or its type, as a draft has
  no header yet for a field's value to be read from. The first that requires anything gives it: its required fields
  and `shape-version` where it records one (`starterFields`), and its required parts as its format writes them
  (`starterBlocks`). A shape requiring nothing leaves the draft blank.
- **A template named wins over a shape that applies**: the template is the writer's choice for the folder, and a draft
  begun from it is checked as any document is, so one that does not fit its shape says so under its title.
- **Asked of `shapes.workspace` 1.1** (`starter(path, shape?)`), the service Shapes' host part offers. Where Shapes is
  off, drafts begin only from templates; where Templates is off, there is no draft text at all, as before.

## 2. A shape chosen where a template is

- **New from template… lists shapes too**, under their own heading after the templates: those written in the workspace
  (`.kuraa/shapes/`, 0586 step 4) that apply to documents by a field's value (*New shape*'s `shape: <id>`, or a
  component's kind changed for the workspace). One chosen makes a document with that field in its header, and what the
  shape begins documents with. A component's own shapes are not listed: their components make their documents, with
  more than the shape knows (Khaani's ＋ asks a field memo's Observation, and puts it in its project's folder).
  A shape applying by folder or type needs no place here: New document in its folder begins with it (§1).
- **Template for new documents… offers them too**: the folder's file then says `shape: <id>` in place of `new:`
  (one or the other; choosing one takes the other away), and a draft there begins as §1 says with that shape.
- **Offered where there are templates or such shapes**, as New from template… was offered only where there were
  templates. Its name stays: a shape chosen here is used as a template is.

## 3. Templates set aside from the documents of their shape

A template carrying its kind's field (a concept map saved as a template says `khaani: concept-map`) was a document of
that kind everywhere: on Khaani's dashboard and in its next steps, in the documents a link may name (a field memo
offered a template Observation), and in the shapes page's counts.

- **Shapes gains a point**, `shapes.set-aside` 1.0 (`SET_ASIDE`): a component gives folders whose documents are not
  documents of their shapes elsewhere. Templates gives its templates folders. Shapes' service says them (`setAside()`),
  so a component reading its own kinds (Khaani) leaves them out too.
- **Still checked where they are open.** A template is checked against the shapes that apply to it, its fields shown
  under its title and its required parts kept, as any document's are: a template should fit what it begins, and a
  writer sees where it no longer does.
- **Templates names no shape of its own** (as 0586 §8 first put it): a template of a shape carries what makes the shape
  apply (its field, its folder), and is checked by it. A field saying which shape a template is of would say again
  what the template's header says already.

## What changes where

- `@kuraa-writer/shapes/contract`: `shapes.workspace` 1.1 (`setAside`, `startable`, `starter`), `shapes.set-aside` 1.0
  (`SET_ASIDE`, `inFolders`). Its host part offers them, leaves set-aside documents out of what it lists, and tells its
  pages again on a commit as well (a templates folder made).
- `@kuraa-writer/templates`: `.kuraa-templates.yml`'s `shape:`; `draftText` falling back on Shapes; the routes and the
  dialog listing shapes; its templates folders given to `shapes.set-aside`. It uses `shapes.workspace` 1.1, which it
  works without.
- Khaani leaves set-aside documents out of a project, and out of the concept maps whose links are made codes ([0589](0589-links-to-concept-maps-made-codes.md)) (`shapes.workspace` 1.1).

## Not yet

- **A template refreshed for its shape**: a template's text brought up to a shape that changed, by the shape's repairs
  applied there, from the shapes page. *Done in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).*
- **Several shapes applying to one draft by where it is**: the first that requires anything begins it; the others'
  findings say what is missing. *Answered in the item itself, and built so.*
- A component's shapes offered in New from template…, where a component wants it.

/* Relationships come only from imported categories, note ownership and explicit tags. */
(function (root) {
  function cleanTag(value) { return String(value || '').trim().replace(/^#+/, '').trim().slice(0, 40); }
  function hashtags(text) {
    return [...String(text || '').matchAll(/(?:^|\s)#([\p{L}\p{N}_/-]{1,40})/gu)].map(m => cleanTag(m[1]));
  }
  function categories(book, notebook) {
    const values = [book.category, ...(notebook?.book?.categories || []).map(c => c.title)].filter(v => typeof v === 'string');
    return [...new Set(values.flatMap(v => v.split(/[-—]/)).map(cleanTag).filter(Boolean))];
  }
  function build(data) {
    const nodes = new Map(), edges = new Map();
    const notebooks = new Map((data.notebooks || []).map(b => [String(b.bookId), b]));
    const addEdge = (source, target, kind) => {
      if (nodes.has(source) && nodes.has(target)) edges.set(source + '|' + target, { source, target, kind });
    };
    const tag = (name, source) => {
      name = cleanTag(name);
      if (!name) return null;
      const id = 'tag:' + name;
      if (!nodes.has(id)) nodes.set(id, { id, kind: 'tag', label: name, sources: [] });
      if (!nodes.get(id).sources.includes(source)) nodes.get(id).sources.push(source);
      return id;
    };
    for (const book of data.books || []) {
      const bookId = String(book.bookId), id = 'book:' + bookId;
      const autoTags = categories(book, notebooks.get(bookId));
      const localTags = [...new Set((data.bookTags?.[bookId] || []).map(cleanTag).filter(Boolean))];
      nodes.set(id, { id, kind: 'book', bookId, label: book.title || '未命名书籍', author: book.author || '',
        cover: book.cover || '', autoTags, localTags, notebookOnly: !!book.notebookOnly, noteCount: 0 });
      for (const [names, source] of [[autoTags, '书籍分类'], [localTags, '本地标签']]) {
        for (const name of names) addEdge(id, tag(name, source), 'tag');
      }
    }
    const notes = [...Object.values(data.notesByBook || {}).flat(), ...(data.localNotes || [])];
    for (const note of notes) {
      const id = 'note:' + note.id, bookId = String(note.bookId || '');
      const parent = nodes.get('book:' + bookId);
      const label = String(note.text || note.quote || '').replace(/\s+/g, ' ').trim();
      const names = [...new Set(hashtags(note.text + ' ' + (note.quote || '')))];
      nodes.set(id, { id, kind: 'note', label: label || '空白笔记', bookId, noteKind: note.kind,
        text: note.text || '', quote: note.quote || '', chapter: note.chapter || '', createdAt: note.createdAt,
        tags: names, parentTitle: parent?.label || '本地摘记', method: note.method,
        excerpt: note.excerpt, retelling: note.retelling, practice: note.practice });
      if (parent) { parent.noteCount++; addEdge(parent.id, id, 'note'); }
      for (const name of names) addEdge(id, tag(name, '笔记标签'), 'tag');
    }
    const list = [...nodes.values()];
    const degree = new Map();
    for (const edge of edges.values()) for (const id of [edge.source, edge.target]) degree.set(id, (degree.get(id) || 0) + 1);
    for (const node of list) node.degree = degree.get(node.id) || 0;
    return { nodes: list, edges: [...edges.values()] };
  }
  function subset(model, query = '', scope = 'all') {
    let allowed = new Set(model.nodes.filter(n => scope !== 'noted' || n.kind !== 'book' || n.noteCount > 0).map(n => n.id));
    let edges = model.edges.filter(e => allowed.has(e.source) && allowed.has(e.target));
    const q = query.trim().toLocaleLowerCase();
    if (q) {
      const matched = new Set(model.nodes.filter(n => allowed.has(n.id) && [n.label, n.author, n.text, n.quote, n.chapter].some(v => String(v || '').toLocaleLowerCase().includes(q))).map(n => n.id));
      const expanded = new Set(matched);
      for (const e of edges) if (matched.has(e.source) || matched.has(e.target)) { expanded.add(e.source); expanded.add(e.target); }
      // Include a matching note's book and that book's tags without claiming semantic links.
      const books = new Set(model.nodes.filter(n => expanded.has(n.id) && n.kind === 'book').map(n => n.id));
      for (const e of edges) if (e.kind === 'tag' && books.has(e.source)) expanded.add(e.target);
      allowed = expanded;
      edges = edges.filter(e => allowed.has(e.source) && allowed.has(e.target));
    }
    const connected = new Set(edges.flatMap(e => [e.source, e.target]));
    return { nodes: model.nodes.filter(n => allowed.has(n.id) && (n.kind !== 'tag' || connected.has(n.id))), edges };
  }
  const api = { build, subset, cleanTag, hashtags, categories };
  root.ReadingGraphModel = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);

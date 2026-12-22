import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { 
  Folder, FolderOpen, FileCode, Download, Star, ChevronRight,
  Code2, ArrowLeft, Terminal, Plus, X, Save, Trash2, Zap,
  Activity, UploadCloud, Pencil
} from 'lucide-react';
import { projectService } from '../services/appServices';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import type { PyodideAPI } from 'pyodide';

/**
 * EXTENSIONES PERMITIDAS
 */
const ALLOWED_EXTENSIONS = [
  'tsx', 'ts', 'js', 'py', 'html', 'css'
];

const syntaxTokens = (code: string, extension: string) => {
  const ext = extension.toLowerCase();
  const isHtml = ext === 'html';
  const isCss = ext === 'css';
  const tokenPattern = isHtml
    ? /<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<\/?[A-Za-z][\w:-]*|\/?>|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|&[\w#]+;/gi
    : isCss
      ? /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|@[\w-]+|#[\da-f]{3,8}\b|--[\w-]+|[A-Za-z_-][\w-]*(?=\s*:)|\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%|s|ms)?\b|[.#][\w-]+/gi
      : /\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|<\/?[A-Za-z][\w.-]*|\b(?:as|async|await|break|case|catch|class|const|continue|default|else|export|extends|false|finally|for|from|function|if|import|in|interface|let|new|null|of|return|static|switch|this|throw|true|try|type|undefined|var|while|yield)\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b/g;

  const tokens: Array<{ value: string; color: string }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(code)) !== null) {
    const value = match[0];
    const index = match.index;
    if (index > lastIndex) tokens.push({ value: code.slice(lastIndex, index), color: 'text-slate-200' });
    let color = 'text-sky-300';
    const before = code.slice(0, index);
    const after = code.slice(index + value.length);

    if (isHtml) {
      if (value.startsWith('<!--') || value.startsWith('<!DOCTYPE')) color = 'text-slate-500';
      else if (value.startsWith('<') || value === '>' || value === '/>') color = 'text-blue-300';
      else if (value.startsWith('"') || value.startsWith("'") || value.startsWith('&')) color = 'text-amber-300';
      else if (/^[\w:-]+$/.test(value)) color = /^(class|id|src|href|alt|type|value|name|style|aria-[\w-]+|data-[\w-]+)$/i.test(value) ? 'text-violet-300' : 'text-emerald-300';
    } else if (isCss) {
      if (value.startsWith('/*')) color = 'text-slate-500';
      else if (value.startsWith('"') || value.startsWith("'")) color = 'text-amber-300';
      else if (value.startsWith('@')) color = 'text-violet-300';
      else if (value.startsWith('#') && /^#[\da-f]{3,8}$/i.test(value)) color = 'text-rose-300';
      else if (value.startsWith('--')) color = 'text-cyan-300';
      else if (/^[.#]/.test(value)) color = 'text-emerald-300';
      else if (/^\d/.test(value)) color = 'text-orange-300';
      else color = 'text-sky-300';
    } else {
      if (value.startsWith('//') || value.startsWith('/*')) color = 'text-slate-500';
      else if (value.startsWith('"') || value.startsWith("'") || value.startsWith('`')) color = 'text-amber-300';
      else if (value.startsWith('<')) color = 'text-blue-300';
      else if (/^\d/.test(value)) color = 'text-orange-300';
      else if (/^(true|false|null|undefined)$/.test(value)) color = 'text-rose-300';
      else if (/^(as|async|await|break|case|catch|class|const|continue|default|else|export|extends|finally|for|from|function|if|import|in|interface|let|new|of|return|static|switch|this|throw|try|type|var|while|yield)$/.test(value)) color = 'text-violet-300';
      else if (/\b(const|let|var|function|class|interface|type)\s+$/.test(before)) color = 'text-cyan-300';
      else if (/\.\s*$/.test(before)) color = 'text-sky-200';
      else if (/^\s*\(/.test(after)) color = 'text-emerald-300';
    }
    tokens.push({ value, color });
    lastIndex = index + value.length;
  }
  if (lastIndex < code.length) tokens.push({ value: code.slice(lastIndex), color: 'text-slate-200' });
  return tokens;
};

interface QuickCompletion {
  label: string;
  insertText: string;
  detail: string;
  cursorOffset?: number;
  replaceStart?: number;
  replaceEnd?: number;
}

let htmlServicePromise: Promise<ReturnType<typeof import('vscode-html-languageservice').getLanguageService>> | undefined;
let cssServicePromise: Promise<ReturnType<typeof import('vscode-css-languageservice').getCSSLanguageService>> | undefined;
const LEGACY_HTML_TAGS = ['acronym', 'applet', 'basefont', 'bgsound', 'big', 'blink', 'center', 'comment', 'command', 'content', 'dir', 'element', 'font', 'frame', 'frameset', 'image', 'isindex', 'keygen', 'layer', 'ilayer', 'listing', 'marquee', 'menuitem', 'multicol', 'nextid', 'nobr', 'noembed', 'noframes', 'param', 'plaintext', 'rb', 'rtc', 'shadow', 'spacer', 'strike', 'tt', 'xmp'];
const SVG_TAGS = ['a', 'altGlyph', 'altGlyphDef', 'altGlyphItem', 'animate', 'animateMotion', 'animateTransform', 'circle', 'clipPath', 'color-profile', 'cursor', 'defs', 'desc', 'discard', 'ellipse', 'feBlend', 'feColorMatrix', 'feComponentTransfer', 'feComposite', 'feConvolveMatrix', 'feDiffuseLighting', 'feDisplacementMap', 'feDistantLight', 'feDropShadow', 'feFlood', 'feFuncA', 'feFuncB', 'feFuncG', 'feFuncR', 'feGaussianBlur', 'feImage', 'feMerge', 'feMergeNode', 'feMorphology', 'feOffset', 'fePointLight', 'feSpecularLighting', 'feSpotLight', 'feTile', 'feTurbulence', 'filter', 'font', 'font-face', 'font-face-format', 'font-face-name', 'font-face-src', 'font-face-uri', 'foreignObject', 'g', 'glyph', 'glyphRef', 'hkern', 'image', 'line', 'linearGradient', 'marker', 'mask', 'metadata', 'missing-glyph', 'mpath', 'path', 'pattern', 'polygon', 'polyline', 'radialGradient', 'rect', 'set', 'stop', 'switch', 'symbol', 'text', 'textPath', 'tref', 'tspan', 'use', 'view', 'vkern'];
const MATHML_TAGS = ['annotation', 'annotation-xml', 'maction', 'maligngroup', 'malignmark', 'math', 'menclose', 'merror', 'mfenced', 'mfrac', 'mfenced', 'mglyph', 'mi', 'mlabeledtr', 'mlongdiv', 'mmultiscripts', 'mn', 'mo', 'mover', 'mpadded', 'mphantom', 'mprescripts', 'mroot', 'mrow', 'ms', 'mscarries', 'mscarry', 'msgroup', 'msline', 'mspace', 'msqrt', 'msrow', 'mstack', 'mstyle', 'msub', 'msubsup', 'msup', 'mtable', 'mtd', 'mtext', 'mtr', 'munder', 'munderover', 'none', 'semantics'];

const getWebLanguageCompletions = async (code: string, cursor: number, extension: string, semanticSource = ''): Promise<QuickCompletion[]> => {
  const { TextDocument } = await import('vscode-languageserver-textdocument');
  let items: Array<{ label: string; detail?: string; insertText?: string; filterText?: string; textEdit?: { newText: string; range?: { start: { line: number; character: number }; end: { line: number; character: number } }; insert?: { start: { line: number; character: number }; end: { line: number; character: number } }; replace?: { start: { line: number; character: number }; end: { line: number; character: number } } }; insertTextFormat?: number }> = [];
  let document: ReturnType<typeof TextDocument.create>;
  if (extension === 'html') {
    const { getLanguageService } = await import('vscode-html-languageservice');
    htmlServicePromise ??= Promise.resolve(getLanguageService());
    const service = await htmlServicePromise;
    document = TextDocument.create('file:///devvia/index.html', 'html', 1, code);
    const htmlDocument = service.parseHTMLDocument(document);
    items = service.doComplete(document, document.positionAt(cursor), htmlDocument).items;
  } else {
    const { getCSSLanguageService } = await import('vscode-css-languageservice');
    cssServicePromise ??= Promise.resolve(getCSSLanguageService());
    const service = await cssServicePromise;
    document = TextDocument.create('file:///devvia/styles.css', 'css', 1, code);
    const stylesheet = service.parseStylesheet(document);
    items = service.doComplete(document, document.positionAt(cursor), stylesheet).items;
  }
  const before = code.slice(0, cursor);
  const tagContext = extension === 'html' && before.lastIndexOf('<') > before.lastIndexOf('>');
  const tagNameContext = tagContext && /<\/?[\w-]*$/.test(before);
  const closingContext = extension === 'html' && /<\/([\w-]*)$/.test(before);
  const prefix = closingContext ? (before.match(/<\/([\w-]*)$/)?.[1] || '') : tagNameContext ? (before.match(/<([\w-]*)$/)?.[1] || '') : (before.match(/[\w$-]+$/)?.[0] || '');
  const sourceTags = [...`${semanticSource}\n${code}`.matchAll(/<([a-z][\w]*-[a-z][\w-]*)\b/gi)].map(match => match[1]);
  if (tagNameContext && !closingContext) {
    const knownTags = new Set(items.map(item => item.label.toLowerCase()));
    for (const tag of [...LEGACY_HTML_TAGS, ...SVG_TAGS, ...MATHML_TAGS, ...sourceTags]) {
      if (!knownTags.has(tag.toLowerCase()) && tag.toLowerCase().startsWith(prefix.toLowerCase())) {
        const detail = LEGACY_HTML_TAGS.includes(tag) ? 'Etiqueta HTML histórica' : SVG_TAGS.includes(tag) ? 'Elemento SVG' : MATHML_TAGS.includes(tag) ? 'Elemento MathML' : 'Web component del proyecto';
        items.push({ label: tag, detail, insertText: tag });
        knownTags.add(tag.toLowerCase());
      }
    }
  }
  return items.filter(item => (closingContext ? (item.filterText || item.label).replace(/^\//, '') : (item.filterText || item.label)).toLowerCase().startsWith(prefix.toLowerCase())).map(item => {
    let replaceStart = cursor - (code.slice(0, cursor).match(/[\w-]+$/)?.[0].length || 0);
    let replaceEnd = cursor;
    const edit = item.textEdit;
    if (edit) {
      const range = 'range' in edit ? edit.range : edit.replace;
      if (range) { replaceStart = document.offsetAt(range.start); replaceEnd = document.offsetAt(range.end); }
    }
    const rawText = edit?.newText || item.insertText || item.label;
    let cursorOffset = rawText.length;
    let text = '';
    for (let index = 0; index < rawText.length;) {
      const token = rawText.slice(index).match(/^\$\{(\d+):([^}]*)\}|^\$\{(\d+)\|([^|]*)\|\}|^\$(\d+)/);
      if (!token) { text += rawText[index++]; continue; }
      const tabIndex = Number(token[1] || token[3] || token[5]);
      if (tabIndex === 0) cursorOffset = text.length;
      text += token[2] || token[4]?.split(',')[0] || '';
      index += token[0].length;
    }
    return { label: closingContext && item.label.startsWith('/') ? `<${item.label}>` : item.label, insertText: text, detail: item.detail || (extension === 'html' ? 'HTML / SVG' : 'CSS'), cursorOffset, replaceStart, replaceEnd };
  });
};

const getQuickCompletions = (code: string, cursor: number, extension: string, semanticSource = ''): { items: QuickCompletion[]; start: number } => {
  const before = code.slice(0, cursor);
  const word = before.match(/[\w$-]+$/)?.[0] || '';
  const start = cursor - word.length;
  const ext = extension.toLowerCase();
  const add = (entries: Array<[string, string, string, number?]>) => entries
    .filter(([label]) => label.toLowerCase().startsWith(word.toLowerCase()))
    .map(([label, insertText, detail, cursorOffset]) => ({ label, insertText, detail, cursorOffset }));
  const searchableCode = `${semanticSource}\n${code}`;
  const declarations = [...searchableCode.matchAll(/\b(?:const|let|var|function|class|interface|type|enum|def|async\s+def)\s+([A-Za-z_$][\w$]*)/g)].map(match => match[1]);
  declarations.push(...[...searchableCode.matchAll(/\b(?:const|let|var)\s*(?:\{([^}]+)\}|\[([^\]]+)\])/g)].flatMap(match => (match[1] || match[2] || '').split(',').map(part => part.trim().split(/[:\s]/)[0]).filter(Boolean)));
  declarations.push(...[...searchableCode.matchAll(/\bimport\s+(?:type\s+)?([A-Za-z_$][\w$]*|\{[^}]+\})/g)].flatMap(match => match[1].replace(/[{}]/g, '').split(',').map(part => part.trim().split(/\s+as\s+/).at(-1) || '').filter(Boolean)));
  if (ext === 'py') declarations.push(...[...searchableCode.matchAll(/^\s*([A-Za-z_]\w*)\s*=|\bfor\s+([A-Za-z_]\w*)\s+in/gm)].flatMap(match => [match[1], match[2]].filter((name): name is string => Boolean(name))));
  declarations.push(...[...searchableCode.matchAll(/\bfunction\s+[\w$]+\s*\(([^)]*)\)|\(([^)]*)\)\s*=>/g)].flatMap(match => (match[1] || match[2] || '').split(',').map(parameter => parameter.trim().split(/[?:=\s]/)[0]).filter(Boolean)));
  const identifiers = [...new Set(declarations)].map(name => [name, name, 'Declarado en el proyecto'] as [string, string, string]);

  if (ext === 'html' || ext === 'tsx') {
    const lastOpen = before.lastIndexOf('<');
    const tagContext = lastOpen > before.lastIndexOf('>');
    if (tagContext && /<\/[\w-]*$/.test(before)) {
      const tags = [...code.matchAll(/<([A-Za-z][\w-]*)\b/g)].map(match => match[1]);
      const entries = [...new Set(tags.length ? tags : ['div', 'span', 'p', 'section', 'main'])].map(tag => [tag, tag, 'Etiqueta de cierre'] as [string, string, string]);
      return { items: add(entries), start };
    }
    if (/(?:class|className)=["'][^"']*$/.test(before)) {
      const classes = [...semanticSource.matchAll(/class(?:Name)?=["']([^"']*)/g)].flatMap(match => match[1].split(/\s+/)).filter(Boolean);
      return { items: add([...new Set(classes)].map(name => [name, name, 'Clase del proyecto'])), start };
    }
    if (tagContext && /<[A-Za-z][\w-]*\s+[^>]*$/.test(before)) {
      const attributes = ['className', 'class', 'id', 'href', 'src', 'alt', 'title', 'type', 'name', 'value', 'onClick', 'aria-label', 'role'];
      return { items: add(attributes.map(attr => [attr, `${attr}=""`, 'Atributo HTML/JSX', attr.length + 2])), start };
    }
    if (tagContext) {
      const tags = ['div', 'span', 'main', 'header', 'footer', 'nav', 'section', 'article', 'button', 'input', 'form', 'label', 'h1', 'h2', 'p', 'a', 'img', 'ul', 'li', 'table', 'strong', 'small'];
      const entries = tags.map(tag => [tag, `${tag}></${tag}>`, 'Etiqueta HTML', tag.length + 1] as [string, string, string, number]);
      return { items: add(entries), start };
    }
  }
  if (ext === 'html') return { items: [], start };

  if (ext === 'css') {
    const openBrace = before.lastIndexOf('{');
    const colon = before.lastIndexOf(':');
    const semicolon = before.lastIndexOf(';');
    const inDeclarationBlock = openBrace > before.lastIndexOf('}');
    if (inDeclarationBlock && colon > openBrace && colon > semicolon) {
      const property = before.slice(openBrace + 1, colon).trim().split(/\s+/).pop()?.toLowerCase() || '';
      const values: Record<string, string[]> = {
        display: ['block', 'flex', 'grid', 'inline-flex', 'none'], position: ['relative', 'absolute', 'fixed', 'sticky'],
        'justify-content': ['center', 'space-between', 'space-around', 'flex-start', 'flex-end'],
        'align-items': ['center', 'stretch', 'flex-start', 'flex-end'], color: ['#000', '#fff', 'currentColor', 'transparent'],
        'background-color': ['transparent', '#fff', '#000', 'currentColor'], 'font-weight': ['400', '500', '600', '700', 'bold'],
        'flex-direction': ['row', 'column', 'row-reverse', 'column-reverse'], overflow: ['hidden', 'auto', 'scroll', 'visible']
      };
      return { items: add((values[property] || ['inherit', 'initial', 'unset', 'auto']).map(value => [value, value, `Valor para ${property}`])), start };
    }
    if (/[.#][\w-]*$/.test(before)) {
      const selectorPrefix = before.match(/[.#]([\w-]*)$/)?.[1] || '';
      const selectorStart = cursor - selectorPrefix.length;
      const classes = [...semanticSource.matchAll(/class(?:Name)?=["']([^"']*)|\.([A-Za-z_-][\w-]*)/g)].flatMap(match => [...(match[1] || '').split(/\s+/), match[2]].filter((name): name is string => Boolean(name)));
      const ids = [...semanticSource.matchAll(/\bid=["']([^"']+)/g)].map(match => match[1]);
      const names = before.match(/[.#][\w-]*$/)?.[0].startsWith('#') ? ids : classes;
      return { items: [...new Set(names)].filter(name => name.startsWith(selectorPrefix)).map(name => ({ label: name, insertText: name, detail: 'Selector del proyecto' })), start: selectorStart };
    }
    const properties = ['display', 'position', 'width', 'height', 'min-width', 'max-width', 'margin', 'padding', 'color', 'background', 'background-color', 'border', 'border-radius', 'font-size', 'font-weight', 'line-height', 'text-align', 'justify-content', 'align-items', 'flex-direction', 'gap', 'grid-template-columns', 'overflow', 'opacity', 'transform', 'transition'];
    return { items: add(properties.map(property => [property, `${property}: `, 'Propiedad CSS', property.length + 2])), start };
  }

  const memberContext = before.match(/\b(console|Math|JSON|Array|Object|String)\.([\w]*)$/);
  if (memberContext) {
    const members: Record<string, string[]> = {
      console: ['log', 'error', 'warn', 'info', 'table', 'debug'], Math: ['abs', 'ceil', 'floor', 'max', 'min', 'random', 'round'],
      JSON: ['parse', 'stringify'], Array: ['from', 'isArray'], Object: ['entries', 'keys', 'values'], String: ['fromCharCode']
    };
    const memberWord = memberContext[2];
    const memberStart = cursor - memberWord.length;
    return { items: (members[memberContext[1]] || []).filter(name => name.startsWith(memberWord)).map(name => ({ label: name, insertText: name, detail: `${memberContext[1]} member` })), start: memberStart };
  }
  const isPython = ext === 'py';
  const keywords = isPython
    ? [['def', 'def name():\n    ', 'Definir función', 4], ['class', 'class Name:\n    ', 'Definir clase', 6], ['for', 'for item in items:\n    ', 'Bucle', 4], ['if', 'if condition:\n    ', 'Condicional', 3], ['try', 'try:\n    \nexcept Exception as error:\n    ', 'Captura de errores', 5], ['print', 'print()', 'Salida', 6], ['return', 'return ', 'Retornar valor', 7], ['import', 'import ', 'Importar módulo', 7]] as Array<[string, string, string, number]>
    : [['const', 'const name = ', 'Constante', 6], ['let', 'let name = ', 'Variable', 4], ['function', 'function name() {\n  \n}', 'Función', 9], ['if', 'if () {\n  \n}', 'Condicional', 4], ['for', 'for (const item of items) {\n  \n}', 'Bucle', 13], ['try', 'try {\n  \n} catch (error) {\n  \n}', 'Captura de errores', 5], ['console.log', 'console.log()', 'Salida de consola', 12], ['return', 'return ', 'Retornar valor', 7], ['async', 'async ', 'Función asíncrona', 6], ['await', 'await ', 'Esperar promesa', 6]] as Array<[string, string, string, number]>;
  return { items: add([...identifiers, ...keywords]), start };
};

interface ProjectFile {
  nombre: string;
  contenido: string;
  ruta: string;
}

interface WorkspaceFile {
  name: string;
  source: 'manual' | 'upload';
  index: number;
}

interface FileTreeEntry {
  name: string;
  path: string;
  type: 'folder' | 'file';
  children?: FileTreeEntry[];
  source?: WorkspaceFile['source'];
  index?: number;
}

const buildFileTree = (files: WorkspaceFile[]): FileTreeEntry[] => {
  const root: FileTreeEntry[] = [];
  files.forEach(file => {
    const parts = file.name.replace(/\\/g, '/').split('/').filter(Boolean);
    let current = root;
    let parentPath = '';
    parts.forEach((part, partIndex) => {
      const path = parentPath ? `${parentPath}/${part}` : part;
      const isFile = partIndex === parts.length - 1;
      if (isFile) {
        current.push({ name: part, path, type: 'file', source: file.source, index: file.index });
      } else {
        let directory = current.find(entry => entry.type === 'folder' && entry.name === part);
        if (!directory) {
          directory = { name: part, path, type: 'folder', children: [] };
          current.push(directory);
        }
        current = directory.children!;
      }
      parentPath = path;
    });
  });

  const sortEntries = (entries: FileTreeEntry[]) => {
    entries.sort((a, b) => a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'folder' ? -1 : 1);
    entries.forEach(entry => entry.children && sortEntries(entry.children));
  };
  sortEntries(root);
  return root;
};

interface Project {
  _id: string;
  nombre: string;
  descripcion: string;
  tags: string[];
  lenguaje: string;
  usuario: {
    _id: string;
    nombre: string;
    avatar?: string;
  };
  archivos: ProjectFile[];
  stars: number;
  forks: number;
  createdAt: string;
}

export const Catalog: React.FC = () => {
  const { t } = useTranslation();
  const { isLoggedIn, user } = useAuth();
  const { showAlert, showConfirm } = useDialog();
  const location = useLocation();

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [selectedFile, setSelectedFile] = useState<ProjectFile | null>(null);
  const [loading, setLoading] = useState(true);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [repoStage, setRepoStage] = useState<'files' | 'details'>('files');
  const [collapsedDirectories, setCollapsedDirectories] = useState<Set<string>>(new Set());
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [newProject, setNewProject] = useState({
    nombre: '',
    descripcion: '',
    tagsString: '',
    lenguaje: 'TypeScript',
    publico: true
  });
  
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [manualFiles, setManualFiles] = useState<ProjectFile[]>([]);
  const [currentManualFile, setCurrentManualFile] = useState({ nombre: '', contenido: '', ruta: '' });
  const [activeManualIndex, setActiveManualIndex] = useState<number | null>(null);
  const [editorView, setEditorView] = useState<'code' | 'preview' | 'console'>('code');
  const [quickEditEnabled, setQuickEditEnabled] = useState(false);
  const [quickCompletions, setQuickCompletions] = useState<QuickCompletion[]>([]);
  const [quickCompletionStart, setQuickCompletionStart] = useState(0);
  const [quickSelection, setQuickSelection] = useState(0);
  const [quickPosition, setQuickPosition] = useState({ left: 18, top: 20 });
  const [consoleOutput, setConsoleOutput] = useState<string[]>([]);
  const [runtimePreviewHtml, setRuntimePreviewHtml] = useState('');
  const [executionNonce, setExecutionNonce] = useState(0);
  const pyodideRef = useRef<Promise<PyodideAPI> | null>(null);
  const editorLineCount = currentManualFile.contenido.split(/\r\n|\r|\n/).length;
  
  const [isSaving, setIsSaving] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorGutterRef = useRef<HTMLDivElement>(null);
  const editorHighlightRef = useRef<HTMLElement>(null);
  const editorTextareaRef = useRef<HTMLTextAreaElement>(null);
  const completionRequestRef = useRef(0);
  const editorExtension = currentManualFile.nombre.split('.').pop()?.toLowerCase() || 'tsx';
  const highlightedTokens = syntaxTokens(currentManualFile.contenido, editorExtension);
  const previewFiles = [...manualFiles];
  const previewHtml = (() => {
    const files = [...previewFiles];
    if (currentManualFile.nombre.trim()) {
      const current = { ...currentManualFile, nombre: currentManualFile.nombre.replace(/\\/g, '/') };
      const index = files.findIndex(file => [file.ruta, file.nombre].filter(Boolean).join('/') === current.nombre);
      if (index >= 0) files[index] = current; else files.push(current);
    }
    const get = (extension: string) => files.find(file => file.nombre.toLowerCase().endsWith(extension))?.contenido || '';
    const html = get('.html') || '<main><h1>Vista previa Devvia</h1><p>Crea un archivo HTML para comenzar.</p></main>';
    const css = get('.css');
    const javascript = get('.js');
    let documentHtml = css ? (/<\/head>/i.test(html) ? html.replace(/<\/head>/i, `<style>${css}</style></head>`) : `<style>${css}</style>${html}`) : html;
    documentHtml = javascript ? (/<\/body>/i.test(documentHtml) ? documentHtml.replace(/<\/body>/i, `<script>${javascript}</script></body>`) : `${documentHtml}<script>${javascript}</script>`) : documentHtml;
    return documentHtml;
  })();
  const runCode = useCallback(async () => {
    if (editorExtension === 'py') {
      setConsoleOutput(['Iniciando Python en WebAssembly…']);
      const output: string[] = [];
      try {
        pyodideRef.current ??= import('pyodide').then(({ loadPyodide }) => loadPyodide({ indexURL: 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/' }));
        const pyodide = await pyodideRef.current;
        pyodide.setStdout({ batched: text => output.push(text) });
        pyodide.setStderr({ batched: text => output.push(`Error: ${text}`) });
        await pyodide.runPythonAsync(currentManualFile.contenido);
        setConsoleOutput(output.length ? output : ['Ejecución finalizada sin salida.']);
      } catch (error) { setConsoleOutput([...output, error instanceof Error ? `${error.name}: ${error.message}` : String(error)]); }
      return;
    }
    if (!['js', 'ts', 'tsx'].includes(editorExtension)) { setConsoleOutput(['Selecciona un archivo .js, .ts, .tsx o .py para ejecutarlo.']); return; }
    setConsoleOutput([]);
    setExecutionNonce(value => value + 1);
  }, [currentManualFile.contenido, editorExtension]);

  useEffect(() => {
    const onRuntimeMessage = (event: MessageEvent) => {
      if (event.data?.channel !== 'devvia-runtime') return;
      setConsoleOutput(previous => [...previous, String(event.data.text)].slice(-150));
    };
    window.addEventListener('message', onRuntimeMessage);
    return () => window.removeEventListener('message', onRuntimeMessage);
  }, []);

  useEffect(() => {
    if (!['js', 'ts', 'tsx'].includes(editorExtension) || !currentManualFile.nombre.trim()) { setRuntimePreviewHtml(''); return; }
    let active = true;
    const timer = window.setTimeout(() => { void (async () => {
      const ts = await import('typescript');
      const result = ts.transpileModule(currentManualFile.contenido, {
        fileName: currentManualFile.nombre,
        reportDiagnostics: true,
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX, sourceMap: false }
      });
      if (!active) return;
      if (editorView === 'console') setConsoleOutput([]);
      const errors = result.diagnostics?.filter(diagnostic => diagnostic.category === ts.DiagnosticCategory.Error) || [];
      if (errors.length) {
        setConsoleOutput(errors.map(diagnostic => {
          const line = diagnostic.file?.getLineAndCharacterOfPosition(diagnostic.start || 0).line;
          return `Compilación · línea ${line === undefined ? '?' : line + 1}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')}`;
        }));
        setRuntimePreviewHtml('');
        return;
      }
      const files = [...manualFiles];
      const currentName = currentManualFile.nombre.replace(/\\/g, '/');
      const currentIndex = files.findIndex(file => [file.ruta, file.nombre].filter(Boolean).join('/') === currentName);
      if (currentIndex >= 0) files[currentIndex] = currentManualFile; else files.push(currentManualFile);
      const find = (extension: string) => files.find(file => file.nombre.toLowerCase().endsWith(extension))?.contenido || '';
      let html = find('.html') || '<main id="root"><h1>Devvia</h1><p>Escribe código para ver el resultado.</p></main>';
      const css = find('.css');
      const otherJs = editorExtension === 'js' ? '' : find('.js');
      const runtime = `${otherJs}\n${result.outputText}`;
      const runtimePayload = JSON.stringify(runtime).replace(/</g, '\\u003c');
      const moduleRunner = `<script type="importmap">{"imports":{"react":"https://esm.sh/react@19","react/jsx-runtime":"https://esm.sh/react@19/jsx-runtime","react-dom/client":"https://esm.sh/react-dom@19/client"}}</script><script type="module">/* run ${executionNonce} */const emit=(kind,args)=>parent.postMessage({channel:'devvia-runtime',text:kind+': '+args.map(v=>{try{return typeof v==='string'?v:JSON.stringify(v)}catch{return String(v)}}).join(' ')},'*');for(const kind of ['log','info','warn','error']){const original=console[kind];console[kind]=(...args)=>{emit(kind,args);original.apply(console,args)}};addEventListener('error',e=>emit('error',[e.message+' (línea '+e.lineno+')']));addEventListener('unhandledrejection',e=>emit('error',[e.reason]));try{const blob=new Blob([${runtimePayload}],{type:'text/javascript'});const mod=await import(URL.createObjectURL(blob));const App=mod.default||mod.App||mod.app;if(${editorExtension === 'tsx' ? 'true' : 'false'}&&typeof App==='function'){const React=await import('react');const ReactDOM=await import('react-dom/client');let root=document.querySelector('#root');if(!root){root=document.createElement('main');root.id='root';document.body.append(root)}ReactDOM.createRoot(root).render(React.createElement(App))}}catch(e){emit('error',[e.stack||e.message||e])}</script>`;
      html = css ? (/<[/]head>/i.test(html) ? html.replace(/<[/]head>/i, `<style>${css}</style></head>`) : `<style>${css}</style>${html}`) : html;
      html = /<[/]body>/i.test(html) ? html.replace(/<[/]body>/i, `${moduleRunner}</body>`) : `${html}${moduleRunner}`;
      setRuntimePreviewHtml(html);
    })(); }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [currentManualFile, editorExtension, editorView, executionNonce, manualFiles]);

  useEffect(() => {
    if (editorExtension !== 'py' || editorView !== 'console') return;
    const timer = window.setTimeout(() => { void runCode(); }, 700);
    return () => window.clearTimeout(timer);
  }, [currentManualFile, editorExtension, editorView, runCode]);
  const workspaceFiles: WorkspaceFile[] = [
    ...manualFiles.map((file, index) => ({ name: [file.ruta, file.nombre].filter(Boolean).join('/'), source: 'manual' as const, index })),
    ...uploadedFiles.map((file, index) => ({ name: file.webkitRelativePath || file.name, source: 'upload' as const, index }))
  ];
  const activeSavedFile = activeManualIndex === null ? undefined : manualFiles[activeManualIndex];
  const activeSavedPath = activeSavedFile ? [activeSavedFile.ruta, activeSavedFile.nombre].filter(Boolean).join('/') : '';
  const hasUnsavedEditorChanges = Boolean(currentManualFile.nombre.trim()) && (
    !activeSavedFile ||
    activeSavedPath !== currentManualFile.nombre.replace(/\\/g, '/') ||
    activeSavedFile.contenido !== currentManualFile.contenido
  );

  const refreshQuickCompletions = (content: string, cursor: number, force = false) => {
    if (!quickEditEnabled && !force) return;
    const request = ++completionRequestRef.current;
    const shouldShow = quickEditEnabled || force;
    const semanticSource = manualFiles.filter(file => [file.ruta, file.nombre].filter(Boolean).join('/') !== currentManualFile.nombre.replace(/\\/g, '/')).map(file => file.contenido).join('\n');
    const applyResult = (items: QuickCompletion[], start: number, limit = true) => {
      if (request !== completionRequestRef.current || !shouldShow) return;
      setQuickCompletions(limit ? items.slice(0, 8) : items);
      setQuickCompletionStart(start);
      setQuickSelection(0);
    };
    if (editorExtension === 'html' || editorExtension === 'css') {
      void getWebLanguageCompletions(content, cursor, editorExtension, semanticSource)
        .then(items => {
          const closingContext = editorExtension === 'html' && /<\/([\w-]*)$/.test(content.slice(0, cursor));
          const fallbackResult = closingContext ? { items: [] as QuickCompletion[], start: cursor } : getQuickCompletions(content, cursor, editorExtension, semanticSource);
          const fallback = fallbackResult.items;
          const labels = new Set(items.map(item => item.label.toLowerCase()));
          applyResult([...items, ...fallback.filter(item => !labels.has(item.label.toLowerCase()))], items[0]?.replaceStart ?? fallbackResult.start, false);
        })
        .catch(() => {
          const result = getQuickCompletions(content, cursor, editorExtension, semanticSource);
          applyResult(result.items, result.start);
        });
    } else {
      const result = getQuickCompletions(content, cursor, editorExtension, semanticSource);
      applyResult(result.items, result.start);
    }
    const textarea = editorTextareaRef.current;
    if (textarea) {
      const lines = content.slice(0, cursor).split('\n');
      const left = Math.min(18 + (lines.at(-1)?.length || 0) * 7.8 - textarea.scrollLeft, Math.max(18, textarea.clientWidth - 330));
      const top = Math.max(4, 16 + (lines.length - 1) * 24 - textarea.scrollTop + 24);
      setQuickPosition({ left, top });
    }
  };

  const acceptQuickCompletion = (completion = quickCompletions[quickSelection]) => {
    const textarea = editorTextareaRef.current;
    if (!completion || !textarea) return;
    const cursor = textarea.selectionEnd;
    const replaceStart = completion.replaceStart ?? quickCompletionStart;
    const replaceEnd = completion.replaceEnd ?? cursor;
    const nextContent = `${currentManualFile.contenido.slice(0, replaceStart)}${completion.insertText}${currentManualFile.contenido.slice(replaceEnd)}`;
    const nextCursor = replaceStart + (completion.cursorOffset ?? completion.insertText.length);
    setCurrentManualFile({ ...currentManualFile, contenido: nextContent });
    setQuickCompletions([]);
    requestAnimationFrame(() => { textarea.focus(); textarea.selectionStart = textarea.selectionEnd = nextCursor; });
  };

  useEffect(() => {
    completionRequestRef.current += 1;
    setQuickCompletions([]);
  }, [editorExtension, currentManualFile.nombre]);

  useEffect(() => {
    const initCatalog = async () => {
      setLoading(true);
      await fetchProjects();
      setLoading(false);
    };
    initCatalog();
  }, [location]);

  useEffect(() => {
    const state = location.state as { selectedProjectId?: string };
    if (state?.selectedProjectId && projects.length > 0) {
      const p = projects.find(p => p._id === state.selectedProjectId);
      if (p) setSelectedProject(p);
    }
  }, [projects, location.state]);

  const fetchProjects = async (): Promise<Project[]> => {
    try {
      const data = await projectService.getAll();
      setProjects(Array.isArray(data) ? data : []);
      return data;
    } catch (err) {
      console.error("Fetch projects error:", err);
      return [];
    }
  };

  const isValidExtension = (fileName: string) => {
    if (!fileName) return false;
    const parts = fileName.split('.');
    if (parts.length < 2) return false;
    const ext = parts.pop()?.toLowerCase();
    return ext ? ALLOWED_EXTENSIONS.includes(ext) : false;
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    else if (e.type === "dragleave") setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFilesToList(Array.from(e.dataTransfer.files));
    }
  };

  const addFilesToList = (files: File[]) => {
    const invalidFiles = files.filter(f => !isValidExtension(f.name));
    if (invalidFiles.length > 0) {
      showAlert(`${t('CATALOG.MODAL.INVALID_EXT')}: ${invalidFiles.map(f => f.name).join(', ')}`);
    }

    const validFiles = files.filter(f => isValidExtension(f.name) && f.size <= 5 * 1024 * 1024);
    setUploadedFiles(prev => [...prev, ...validFiles]);
  };

  const removeUploadedFile = (index: number) => {
    setUploadedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleAddManualFile = () => {
    if (!currentManualFile.nombre.trim()) return showAlert(t('CATALOG.MODAL.NEED_NAME'));
    if (!isValidExtension(currentManualFile.nombre)) return showAlert(t('CATALOG.MODAL.INVALID_EXT'));

    const pathParts = currentManualFile.nombre.replace(/\\/g, '/').split('/').filter(Boolean);
    if (pathParts.some(part => part === '.' || part === '..')) return showAlert('La ruta del archivo no es válida.');
    const fileName = pathParts.pop()!;
    const fullPath = [...pathParts, fileName].join('/');
    if (workspaceFiles.some(file => file.name === fullPath && !(file.source === 'manual' && file.index === activeManualIndex))) {
      return showAlert('Ya existe un archivo con esa ruta.');
    }
    const fileToSave = { ...currentManualFile, nombre: fileName, ruta: pathParts.join('/') };
    const editorFile = { ...fileToSave, nombre: currentManualFile.nombre.replace(/\\/g, '/'), ruta: '' };

    if (activeManualIndex !== null) {
      setManualFiles(prev => prev.map((file, index) => index === activeManualIndex ? fileToSave : file));
    } else {
      setManualFiles(prev => [...prev, fileToSave]);
      setActiveManualIndex(manualFiles.length);
    }
    setCurrentManualFile(editorFile);
  };

  const removeManualFile = (index: number) => {
    setManualFiles(prev => prev.filter((_, i) => i !== index));
    if (activeManualIndex === index) {
      setActiveManualIndex(null);
      setCurrentManualFile({ nombre: '', contenido: '', ruta: '' });
    } else if (activeManualIndex !== null && activeManualIndex > index) {
      setActiveManualIndex(activeManualIndex - 1);
    }
  };

  const openManualFile = (file: ProjectFile, index: number) => {
    setCurrentManualFile({ ...file, nombre: [file.ruta, file.nombre].filter(Boolean).join('/'), ruta: '' });
    setActiveManualIndex(index);
  };

  const openUploadedFile = async (index: number) => {
    const file = uploadedFiles[index];
    if (!file) return;
    const path = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop() || file.name;
    const content = await file.text();
    setManualFiles(prev => [...prev, { nombre: name, contenido: content, ruta: parts.join('/') }]);
    setUploadedFiles(prev => prev.filter((_, fileIndex) => fileIndex !== index));
    setCurrentManualFile({ nombre: path, contenido: content, ruta: '' });
    setActiveManualIndex(manualFiles.length);
  };

  const toggleDirectory = (path: string) => {
    setCollapsedDirectories(previous => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const directoryTree = buildFileTree(workspaceFiles);

  const renderTree = (entries: FileTreeEntry[], depth = 0): React.ReactNode => entries.map(entry => (
    <React.Fragment key={entry.path}>
      <div className="group/tree-row flex items-center" style={{ paddingLeft: `${12 + depth * 14}px` }}>
        <button
          type="button"
          onClick={() => {
            if (entry.type === 'folder') toggleDirectory(entry.path);
            else if (entry.source === 'manual' && entry.index !== undefined) openManualFile(manualFiles[entry.index], entry.index);
            else if (entry.source === 'upload' && entry.index !== undefined) void openUploadedFile(entry.index);
          }}
          className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg py-2 pr-2 text-left text-xs transition ${entry.type === 'file' && currentManualFile.nombre === entry.path ? 'bg-blue-500/15 text-blue-300' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'}`}
        >
          {entry.type === 'folder' ? (
            <><ChevronRight size={13} className={`shrink-0 transition-transform ${collapsedDirectories.has(entry.path) ? '' : 'rotate-90'}`} /><FolderOpen size={15} className="shrink-0 text-amber-300" /><span className="truncate">{entry.name}</span></>
          ) : (
            <><span className="w-[13px] shrink-0" /><FileCode size={15} className="shrink-0 text-blue-300" /><span className="truncate">{entry.name}</span></>
          )}
        </button>
        {entry.type === 'file' && entry.index !== undefined && (
          <button type="button" aria-label={`Eliminar ${entry.name}`} onClick={() => entry.source === 'manual' ? removeManualFile(entry.index!) : removeUploadedFile(entry.index!)} className="rounded p-1.5 text-slate-600 opacity-0 transition hover:bg-rose-500/10 hover:text-rose-400 group-hover/tree-row:opacity-100"><Trash2 size={13} /></button>
        )}
      </div>
      {entry.type === 'folder' && !collapsedDirectories.has(entry.path) && entry.children && renderTree(entry.children, depth + 1)}
    </React.Fragment>
  ));

  const startManualFile = () => {
    setCurrentManualFile({ nombre: '', contenido: '', ruta: '' });
    setActiveManualIndex(null);
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const textarea = e.currentTarget;
    if (quickEditEnabled && (e.ctrlKey || e.metaKey) && e.code === 'Space') {
      e.preventDefault();
      refreshQuickCompletions(currentManualFile.contenido, textarea.selectionStart, true);
      return;
    }
    if (quickEditEnabled && e.key === 'Escape') { completionRequestRef.current += 1; setQuickCompletions([]); return; }
    if (quickEditEnabled && quickCompletions.length && e.key === 'ArrowDown') {
      e.preventDefault();
      setQuickSelection(index => (index + 1) % quickCompletions.length);
      return;
    }
    if (quickEditEnabled && quickCompletions.length && e.key === 'ArrowUp') {
      e.preventDefault();
      setQuickSelection(index => (index - 1 + quickCompletions.length) % quickCompletions.length);
      return;
    }
    if (quickEditEnabled && quickCompletions.length && (e.key === 'Tab' || e.key === 'Enter')) {
      e.preventDefault();
      acceptQuickCompletion();
      return;
    }
    if (quickEditEnabled && e.key === '>' && (editorExtension === 'html' || editorExtension === 'tsx')) {
      const before = currentManualFile.contenido.slice(0, textarea.selectionStart);
      const tag = before.match(/<([A-Za-z][\w-]*)(?:\s[^>]*)?$/);
      if (tag && !['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'].includes(tag[1].toLowerCase())) {
        e.preventDefault();
        const start = textarea.selectionStart;
        const existingClose = new RegExp(`^\\s*</${tag[1]}\\s*>`, 'i').test(currentManualFile.contenido.slice(textarea.selectionEnd));
        const insertion = existingClose ? '>' : `></${tag[1]}>`;
        const nextContent = `${currentManualFile.contenido.slice(0, start)}${insertion}${currentManualFile.contenido.slice(textarea.selectionEnd)}`;
        setCurrentManualFile({ ...currentManualFile, contenido: nextContent });
        setQuickCompletions([]);
        requestAnimationFrame(() => { textarea.selectionStart = textarea.selectionEnd = start + 1; });
        return;
      }
    }
    const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
    if (quickEditEnabled && pairs[e.key] && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const selectedText = currentManualFile.contenido.slice(start, end);
      const insertion = `${e.key}${selectedText}${pairs[e.key]}`;
      const nextContent = `${currentManualFile.contenido.slice(0, start)}${insertion}${currentManualFile.contenido.slice(end)}`;
      setCurrentManualFile({ ...currentManualFile, contenido: nextContent });
      setQuickCompletions([]);
      requestAnimationFrame(() => { textarea.selectionStart = start + 1; textarea.selectionEnd = start + 1 + selectedText.length; });
      return;
    }
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const nextContent = `${currentManualFile.contenido.slice(0, start)}  ${currentManualFile.contenido.slice(end)}`;
    setCurrentManualFile({ ...currentManualFile, contenido: nextContent });
    requestAnimationFrame(() => {
      textarea.selectionStart = textarea.selectionEnd = start + 2;
    });
  };

  const handleCreateProject = async () => {
    if (!newProject.nombre.trim()) return showAlert(t('CATALOG.MODAL.NEED_PROJECT_NAME'));
    if (!newProject.descripcion.trim()) return showAlert(t('CATALOG.MODAL.NEED_DESC'));
    
    // En edición no es obligatorio subir archivos nuevos
    if (!editingProject && uploadedFiles.length === 0 && manualFiles.length === 0) {
      return showAlert(t('CATALOG.MODAL.EMPTY_BUFFER'));
    }

    try {
      setIsSaving(true);
      
      const tagsArray = newProject.tagsString.split(',').map(t => t.trim()).filter(t => t !== '');
      
      if (editingProject) {
        // ACTUALIZAR (Metadata solamente en esta versión simplificada)
        await projectService.update(editingProject._id, {
          nombre: newProject.nombre.trim(),
          descripcion: newProject.descripcion.trim(),
          lenguaje: newProject.lenguaje,
          publico: newProject.publico,
          tags: tagsArray
        });
        showAlert(t('CATALOG.PROJECT.UPDATE_SUCCESS'));
      } else {
        // CREAR (Multipart)
        const formData = new FormData();
        formData.append('nombre', newProject.nombre.trim());
        formData.append('descripcion', newProject.descripcion.trim());
        formData.append('lenguaje', newProject.lenguaje);
        formData.append('publico', String(newProject.publico));
        formData.append('tags', JSON.stringify(tagsArray));

        uploadedFiles.forEach(file => {
          formData.append('files', file);
        });

        formData.append('manualFiles', JSON.stringify(manualFiles));
        await projectService.create(formData);
        showAlert(t('CATALOG.MODAL.SUCCESS'));
      }
      
      setShowCreateModal(false);
      resetState();
      await fetchProjects();
    } catch (err: any) {
      console.error("Critical Deployment Error:", err);
      const serverError = err.response?.data;
      const message = serverError?.message || err.message || "Internal Server Error";
      showAlert(`${t('CATALOG.MODAL.DEPLOY_ERROR')}: ${message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditProject = (p: Project) => {
    setEditingProject(p);
    setNewProject({
      nombre: p.nombre,
      descripcion: p.descripcion,
      tagsString: p.tags.join(', '),
      lenguaje: p.lenguaje,
      publico: true // Opcional: podrías guardarlo en el modelo
    });
    setRepoStage('details');
    setShowCreateModal(true);
  };

  const handleDeleteProject = async (id: string) => {
    showConfirm(t('CATALOG.PROJECT.CONFIRM_DELETE'), async () => {
      try {
        await projectService.remove(id);
        showAlert(t('CATALOG.PROJECT.DELETE_SUCCESS'));
        await fetchProjects();
        if (selectedProject?._id === id) setSelectedProject(null);
      } catch (err: any) {
        console.error("Delete project error:", err);
        const msg = err.response?.data?.message || err.message;
        showAlert(`${t('CATALOG.PROJECT.DELETE_ERROR')}: ${msg}`);
      }
    });
  };

  const resetState = () => {
    setEditingProject(null);
    setNewProject({ nombre: '', descripcion: '', tagsString: '', lenguaje: 'TypeScript', publico: true });
    setUploadedFiles([]);
    setManualFiles([]);
    setCurrentManualFile({ nombre: '', contenido: '', ruta: '' });
    setActiveManualIndex(null);
  };

  const handleDownloadZip = async (id: string, name: string) => {
    try {
      const response = await projectService.downloadZip(id);
      const url = window.URL.createObjectURL(new Blob([response]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${name.replace(/\s+/g, '-')}-devvia.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      console.error("Download error:", err);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center gap-6">
        <Activity className="text-blue-500 animate-spin" size={48} />
        <p className="text-blue-200/40 font-mono tracking-widest animate-pulse uppercase text-xs">Sincronizando con Devvia Cloud...</p>
      </div>
    );
  }

  if (selectedProject) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pt-28 pb-20 px-6 animate-in fade-in duration-700 text-left">
        <div className="max-w-7xl mx-auto">
          <button 
            onClick={() => { setSelectedProject(null); setSelectedFile(null); }}
            className="flex items-center gap-2 text-slate-500 hover:text-blue-600 dark:text-white/40 dark:hover:text-white transition-all mb-8 font-black group uppercase text-xs tracking-widest"
          >
            <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" /> {t('CATALOG.PROJECT.BACK')}
          </button>

          <div className="bg-white dark:bg-white/5 rounded-[3.5rem] border border-slate-200 dark:border-white/10 overflow-hidden shadow-2xl backdrop-blur-3xl relative">
            <div className="p-8 md:p-16 border-b border-slate-100 dark:border-white/5 flex flex-col md:flex-row justify-between items-start md:items-center gap-8 relative z-10">
              <div className="flex-1">
                <div className="flex items-center gap-4 mb-6">
                  <div className="p-4 bg-blue-600 text-white rounded-[1.5rem] shadow-xl shadow-blue-500/20">
                    <Terminal size={32} />
                  </div>
                  <div>
                    <h1 className="text-4xl md:text-5xl font-headings font-black text-slate-900 dark:text-white leading-none tracking-tighter uppercase">{selectedProject.nombre}</h1>
                    <div className="flex items-center gap-2 mt-2">
                       <span className="text-[10px] font-black uppercase bg-blue-500/10 text-blue-500 px-3 py-1 rounded-full border border-blue-500/20">{selectedProject.lenguaje}</span>
                       <span className="text-[10px] font-black uppercase text-slate-400">Publicado: {new Date(selectedProject.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>
                <p className="text-slate-500 dark:text-white/50 max-w-3xl text-xl leading-relaxed font-medium">{selectedProject.descripcion}</p>
              </div>
              
              <button 
                onClick={() => handleDownloadZip(selectedProject._id, selectedProject.nombre)}
                className="w-full md:w-auto px-10 py-5 bg-slate-950 dark:bg-white text-white dark:text-slate-950 rounded-[2rem] font-black flex items-center justify-center gap-3 shadow-2xl hover:scale-105 transition-all active:scale-95"
              >
                <Download size={22} /> {t('CATALOG.PROJECT.DOWNLOAD_SOURCE')}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[650px]">
              <div className="lg:col-span-3 border-r border-slate-100 dark:border-white/5 p-8 bg-slate-50/50 dark:bg-white/[0.02]">
                <h3 className="text-[10px] font-black text-slate-400 dark:text-white/30 uppercase tracking-[0.2em] mb-8">{t('CATALOG.PROJECT.FILES_EXPLORER')}</h3>
                <div className="space-y-2">
                  {selectedProject.archivos.map((file, i) => (
                    <button 
                      key={i}
                      onClick={() => setSelectedFile(file)}
                      className={`w-full flex items-center gap-3 px-5 py-4 rounded-2xl text-sm font-black transition-all ${
                        selectedFile?.nombre === file.nombre 
                        ? 'bg-blue-600 text-white shadow-xl translate-x-2' 
                        : 'text-slate-600 dark:text-white/40 hover:bg-white dark:hover:bg-white/5'
                      }`}
                    >
                      <FileCode size={20} className={selectedFile?.nombre === file.nombre ? 'opacity-100' : 'opacity-30'} />
                      {file.nombre}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-9 p-8 bg-white dark:bg-[#08090f] relative">
                {selectedFile ? (
                  <div className="h-full flex flex-col animate-in fade-in duration-500">
                    <div className="flex items-center gap-2 mb-8 text-slate-400 dark:text-white/20 text-[10px] font-black font-mono uppercase tracking-widest bg-slate-50 dark:bg-white/5 w-fit px-4 py-2 rounded-full border border-slate-200 dark:border-white/10">
                      <Folder size={14} className="text-blue-500" /> devvia / storage / {selectedProject.nombre} / {selectedFile.nombre}
                    </div>
                    <div className="flex-1 rounded-[2.5rem] bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/5 p-8 overflow-hidden flex flex-col shadow-inner">
                        <pre className="flex-1 font-mono text-sm leading-relaxed text-slate-700 dark:text-blue-100/90 overflow-auto scrollbar-thin scrollbar-thumb-blue-500/20">
                          <code>{selectedFile.contenido}</code>
                        </pre>
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center opacity-10">
                    <Terminal size={120} className="mb-6 text-slate-400 dark:text-white" />
                    <p className="text-2xl font-black uppercase tracking-tighter dark:text-white italic">{t('CATALOG.PROJECT.SELECT_FILE_MSG')}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pt-32 pb-20 px-6 transition-colors duration-300 text-left">
      <div className="max-w-7xl mx-auto">
        <header className="flex flex-col md:flex-row justify-between items-end mb-20 gap-8">
          <div className="max-w-3xl">
            <h1 className="text-6xl md:text-8xl font-headings font-black text-slate-900 dark:text-white mb-8 leading-none tracking-tighter uppercase italic">
              {t('CATALOG.HEADER.TITLE')}
            </h1>
            <p className="text-2xl text-slate-500 dark:text-white/30 font-medium leading-relaxed">
              {t('CATALOG.HEADER.SUBTITLE')}
            </p>
          </div>
          
          {isLoggedIn && (
            <button 
              onClick={() => { resetState(); setRepoStage('files'); setCollapsedDirectories(new Set()); setShowCreateModal(true); }}
              className="px-10 py-5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-[2rem] font-black flex items-center gap-3 shadow-2xl shadow-emerald-500/30 transition-all hover:scale-105 active:scale-95 animate-in slide-in-from-right-10"
            >
              <Plus size={28} strokeWidth={3} /> {t('CATALOG.PROJECT.NEW')}
            </button>
          )}
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
          {projects.map((p, i) => (
            <div 
              key={p._id} 
              onClick={() => setSelectedProject(p)}
              className="group p-10 rounded-[3.5rem] bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:border-blue-500/50 transition-all duration-500 shadow-xl hover:shadow-2xl cursor-pointer animate-in fade-in zoom-in overflow-hidden relative"
              style={{ animationDelay: `${i * 100}ms` }}
            >
              {/* ACCIONES DE PROPIETARIO (Flotantes) */}
              {isLoggedIn && (user?._id === (typeof p.usuario === 'string' ? p.usuario : p.usuario?._id)) && (
                <div className="absolute top-8 right-8 flex gap-2 z-20 opacity-0 group-hover:opacity-100 transition-all translate-y-4 group-hover:translate-y-0">
                  <button 
                    onClick={(e) => { e.stopPropagation(); handleEditProject(p); }}
                    className="p-3 rounded-2xl bg-white/10 dark:bg-black/40 backdrop-blur-md border border-white/20 text-blue-500 hover:bg-blue-600 hover:text-white shadow-xl transition-all"
                    title={t('CATALOG.PROJECT.EDIT')}
                  >
                    <Pencil size={18} />
                  </button>
                  <button 
                    onClick={(e) => { e.stopPropagation(); handleDeleteProject(p._id); }}
                    className="p-3 rounded-2xl bg-white/10 dark:bg-black/20 backdrop-blur-md border border-white/20 text-red-500 hover:bg-red-600 hover:text-white shadow-xl transition-all"
                    title={t('CATALOG.PROJECT.DELETE')}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              )}

              <div className="absolute top-0 right-0 p-6 opacity-0 group-hover:opacity-10 transition-opacity">
                 <Terminal size={100} />
              </div>

              <div className="flex justify-between items-start mb-8">
                <div className="w-16 h-16 rounded-[1.5rem] bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400 group-hover:bg-blue-600 group-hover:text-white transition-all duration-500">
                  <FileCode size={32} />
                </div>
                <div className="flex items-center gap-1.5 text-slate-400 group-hover:text-yellow-400 transition-colors">
                  <Star size={18} className="fill-current" />
                  <span className="text-sm font-black tracking-tighter">{p.stars}</span>
                </div>
              </div>

              <h3 className="text-3xl font-headings font-black text-slate-900 dark:text-white mb-4 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors uppercase tracking-tight line-clamp-1">
                {p.nombre}
              </h3>
              <p className="text-slate-500 dark:text-white/40 text-lg mb-10 line-clamp-2 leading-relaxed h-14 font-medium">
                {p.descripcion}
              </p>

              <div className="flex flex-wrap gap-2 mb-10">
                {p.tags.map(tag => (
                  <span key={tag} className="text-[10px] font-black uppercase px-3 py-1 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-400 border border-slate-200 dark:border-white/10">
                    {tag}
                  </span>
                ))}
              </div>

              <div className="flex items-center justify-between pt-8 border-t border-slate-100 dark:border-white/5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 ring-4 ring-transparent group-hover:ring-blue-500/20 transition-all">
                    <img src={p.usuario?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${p.nombre}`} alt={p.usuario?.nombre} className="w-full h-full object-cover" />
                  </div>
                  <span className="text-xs font-black text-slate-400 uppercase tracking-[0.1em]">{p.usuario?.nombre}</span>
                </div>
                <div className="text-blue-600 dark:text-blue-400 font-black text-[10px] uppercase tracking-widest opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0 transition-all">
                   {t('CATALOG.PROJECT.INSPECT_CODE')}
                </div>
              </div>
            </div>
          ))}
        </div>

        {showCreateModal && (
          <section className="fixed inset-0 z-[100] overflow-y-auto bg-slate-100 text-left dark:bg-[#080b12]">
            <div className="mx-auto flex min-h-screen max-w-[1800px] flex-col px-4 py-5 sm:px-8 lg:px-10">
              <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-white/10">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="rounded-2xl bg-blue-500/10 p-3 text-blue-500"><Code2 size={24} /></div>
                  <div className="min-w-0">
                    <h2 className="truncate text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white sm:text-2xl">{editingProject ? 'Editar repositorio' : 'Nuevo repositorio'}</h2>
                    <p className="text-xs text-slate-500">{repoStage === 'files' ? 'Organiza los archivos y prepara el código' : 'Completa la información antes de publicar'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="hidden items-center gap-2 sm:flex">
                    <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${repoStage === 'files' ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500 dark:bg-white/10'}`}>1 · Archivos</span>
                    <span className="text-slate-400">›</span>
                    <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${repoStage === 'details' ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500 dark:bg-white/10'}`}>2 · Detalles</span>
                  </div>
                  <button type="button" onClick={() => { setShowCreateModal(false); resetState(); }} className="rounded-xl p-2 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-500" aria-label="Cerrar"><X size={22} /></button>
                </div>
              </header>

              {repoStage === 'files' ? (
                <main className="flex flex-1 flex-col gap-5">
                  <div className="grid flex-1 grid-cols-1 gap-5 lg:min-h-[calc(100vh-190px)] lg:grid-cols-[minmax(220px,280px)_minmax(0,1fr)]">
                    <aside className="flex min-h-[280px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#101521] lg:min-h-0">
                      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/10">
                        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-300"><Folder size={15} className="text-amber-400" /> Explorer</div>
                        <span className="text-[10px] text-slate-500">{workspaceFiles.length} archivos</span>
                      </div>
                      <div className="flex gap-2 border-b border-slate-200 p-3 dark:border-white/10">
                        <button type="button" onClick={startManualFile} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-500"><Plus size={14} /> Archivo</button>
                        <button type="button" onClick={() => fileInputRef.current?.click()} className="flex items-center justify-center rounded-lg border border-slate-200 px-3 text-slate-500 hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/5" aria-label="Subir archivos"><UploadCloud size={16} /></button>
                        <input ref={fileInputRef} type="file" multiple accept={ALLOWED_EXTENSIONS.map(ext => `.${ext}`).join(',')} className="hidden" onChange={e => { if (e.target.files) addFilesToList(Array.from(e.target.files)); e.target.value = ''; }} />
                      </div>
                      <div className="flex-1 overflow-y-auto p-2">
                        {directoryTree.length ? renderTree(directoryTree) : (
                          <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 px-4 text-center text-slate-500">
                            <Folder size={32} className="opacity-40" />
                            <p className="text-xs">Crea un archivo o sube código para empezar.</p>
                          </div>
                        )}
                      </div>
                      <div
                        onDragEnter={handleDrag}
                        onDragLeave={handleDrag}
                        onDragOver={handleDrag}
                        onDrop={handleDrop}
                        className={`m-3 rounded-xl border border-dashed px-3 py-4 text-center text-[11px] text-slate-500 transition ${dragActive ? 'border-blue-500 bg-blue-500/10 text-blue-400' : 'border-slate-300 dark:border-white/10'}`}
                      >Suelta aquí archivos .tsx, .ts, .js, .py, .html o .css</div>
                    </aside>

                    <section className="flex min-h-[520px] min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0b1120] shadow-xl lg:min-h-0">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#111827] px-4 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex gap-1.5" aria-hidden="true"><span className="h-2.5 w-2.5 rounded-full bg-rose-400" /><span className="h-2.5 w-2.5 rounded-full bg-amber-300" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /></div>
                          <span className="truncate text-xs font-bold text-slate-300">{currentManualFile.nombre || 'Selecciona o crea un archivo'}</span>
                        </div>
                        <span className="rounded-lg bg-white/5 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{editorExtension}</span>
                      </div>
                      <div className="flex items-center gap-2 border-b border-white/5 px-4 py-2">
                        {(['code', ...(manualFiles.some(file => /\.(html|css|js|ts|tsx)$/i.test(file.nombre)) || /\.(html|css|js|ts|tsx)$/i.test(currentManualFile.nombre) ? ['preview'] : []), ...(editorExtension === 'js' || editorExtension === 'ts' || editorExtension === 'tsx' || editorExtension === 'py' ? ['console'] : [])] as Array<'code' | 'preview' | 'console'>).map(view => <button key={view} type="button" onClick={() => setEditorView(view)} className={`rounded-lg px-3 py-2 text-xs font-bold ${editorView === view ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-white/5'}`}>{view === 'code' ? 'Código' : view === 'preview' ? 'Vista real' : 'Consola'}</button>)}
                        {editorView === 'console' && <button type="button" onClick={runCode} className="ml-auto inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white"><Terminal size={14} /> Ejecutar</button>}
                        <button type="button" aria-pressed={quickEditEnabled} onClick={() => { const enabling = !quickEditEnabled; setQuickEditEnabled(enabling); if (enabling && editorTextareaRef.current) { const textarea = editorTextareaRef.current; refreshQuickCompletions(currentManualFile.contenido, textarea.selectionStart, true); textarea.focus(); } else { completionRequestRef.current += 1; setQuickCompletions([]); } }} className={`ml-auto inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ${quickEditEnabled ? 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}><Zap size={14} /> Edición rápida {quickEditEnabled ? 'ON' : 'OFF'}</button>
                      </div>
                      {editorView === 'code' && <div className="flex items-center gap-3 border-b border-white/5 px-4 py-3">
                        <FileCode size={16} className="shrink-0 text-blue-400" />
                        <input type="text" placeholder="src/App.tsx" aria-label="Ruta y nombre del archivo" className="min-w-0 flex-1 bg-transparent text-sm font-mono font-semibold text-slate-100 outline-none placeholder:text-slate-600" value={currentManualFile.nombre} onChange={e => setCurrentManualFile({ ...currentManualFile, nombre: e.target.value })} />
                        <button type="button" onClick={handleAddManualFile} disabled={!currentManualFile.nombre.trim()} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-500 disabled:opacity-40"><Save size={14} /> {activeManualIndex === null ? 'Guardar archivo' : 'Guardar cambios'}</button>
                      </div>}
                      {editorView === 'code' && <div className="flex min-h-0 flex-1 overflow-hidden bg-[#0b1120]">
                        <div ref={editorGutterRef} aria-hidden="true" className="w-12 shrink-0 overflow-hidden border-r border-white/5 bg-[#0e1627] py-4 text-right font-mono text-xs leading-6 text-slate-600 sm:w-14">
                          {Array.from({ length: editorLineCount }, (_, index) => <div key={index} className="pr-3">{index + 1}</div>)}
                        </div>
                        <div className="relative min-w-0 flex-1 overflow-hidden">
                          <pre ref={editorHighlightRef} aria-hidden="true" className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre px-4 py-4 font-mono text-[13px] leading-6 sm:px-5"><code>{highlightedTokens.map((token, index) => <span key={`${index}-${token.value}`} className={token.color}>{token.value}</span>)}</code></pre>
                          <textarea ref={editorTextareaRef} aria-label={`Contenido del archivo ${editorExtension.toUpperCase()}`} spellCheck={false} autoCapitalize="off" autoComplete="off" value={currentManualFile.contenido} onChange={e => { const content = e.target.value; setCurrentManualFile({ ...currentManualFile, contenido: content }); refreshQuickCompletions(content, e.target.selectionStart); }} onClick={e => refreshQuickCompletions(currentManualFile.contenido, e.currentTarget.selectionStart)} onKeyUp={e => { if (!['ArrowDown', 'ArrowUp', 'Tab', 'Enter', 'Escape'].includes(e.key)) refreshQuickCompletions(currentManualFile.contenido, e.currentTarget.selectionStart); }} onKeyDown={handleEditorKeyDown} onScroll={e => { if (editorGutterRef.current) editorGutterRef.current.scrollTop = e.currentTarget.scrollTop; if (editorHighlightRef.current) { editorHighlightRef.current.scrollTop = e.currentTarget.scrollTop; editorHighlightRef.current.scrollLeft = e.currentTarget.scrollLeft; } if (quickEditEnabled) refreshQuickCompletions(currentManualFile.contenido, e.currentTarget.selectionStart); }} placeholder={editorExtension === 'html' ? '<main></main>' : editorExtension === 'css' ? '.container {\n  display: flex;\n}' : '// Escribe tu código aquí'} className="absolute inset-0 z-10 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent px-4 py-4 font-mono text-[13px] leading-6 text-transparent caret-slate-100 outline-none selection:bg-blue-500/30 placeholder:text-slate-700 sm:px-5" />
                          {quickEditEnabled && quickCompletions.length > 0 && editorView === 'code' && <div role="listbox" aria-label="Sugerencias de código" className="absolute z-20 max-h-60 w-72 overflow-y-auto rounded-xl border border-slate-700 bg-[#111827] p-1.5 shadow-2xl" style={{ left: quickPosition.left, top: quickPosition.top }}>
                            {quickCompletions.map((completion, index) => <button key={`${completion.label}-${index}`} type="button" role="option" aria-selected={quickSelection === index} onMouseDown={event => event.preventDefault()} onClick={() => acceptQuickCompletion(completion)} className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left ${quickSelection === index ? 'bg-blue-500/20 text-white' : 'text-slate-300 hover:bg-white/5'}`}><span className="truncate font-mono text-xs">{completion.label}</span><span className="shrink-0 text-[10px] text-slate-500">{completion.detail}</span></button>)}
                            <div className="px-3 py-1 text-[9px] text-slate-600">↑ ↓ elegir · Tab/Enter completar · Esc cerrar</div>
                          </div>}
                        </div>
                      </div>}
                      {editorView === 'preview' && <iframe title="Vista real del proyecto" sandbox="allow-scripts" srcDoc={runtimePreviewHtml || previewHtml} className="min-h-[420px] flex-1 bg-white" />}
                      {editorView === 'console' && ['js', 'ts', 'tsx'].includes(editorExtension) && <iframe title="Ejecución aislada" sandbox="allow-scripts" srcDoc={runtimePreviewHtml} className="fixed bottom-0 left-0 h-px w-px overflow-hidden opacity-0" aria-hidden="true" />}
                      {editorView === 'console' && <div className="min-h-[420px] flex-1 overflow-auto bg-[#080d17] p-4 font-mono text-xs text-slate-200"><div className="mb-3 flex items-center justify-between text-slate-500"><span>Salida de ejecución · {editorExtension.toUpperCase()}</span><button type="button" onClick={() => setConsoleOutput([])} className="hover:text-white">Limpiar</button></div>{consoleOutput.length ? consoleOutput.map((line, index) => <div key={index} className="border-t border-white/5 py-2">{line}</div>) : <p className="text-slate-600">Pulsa Ejecutar para iniciar el código.</p>}</div>}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#111827] px-4 py-3 text-[11px] font-medium text-slate-500">
                        <span>{editorLineCount} {editorLineCount === 1 ? 'línea' : 'líneas'} · {currentManualFile.contenido.length} caracteres</span>
                        <span>Lenguajes admitidos: TSX · TS · JS · Python · HTML · CSS</span>
                      </div>
                    </section>
                  </div>

                  <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-white/10">
                    <div className="flex flex-col items-end gap-2">
                      {hasUnsavedEditorChanges && <span className="text-xs text-amber-500">Guarda los cambios del archivo antes de continuar.</span>}
                      <button type="button" onClick={() => setRepoStage('details')} disabled={(workspaceFiles.length === 0 && !editingProject) || hasUnsavedEditorChanges} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-900/20 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40">Siguiente: detalles <ChevronRight size={17} /></button>
                    </div>
                  </div>
                </main>
              ) : (
                <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center py-6">
                  <div className="mb-6 flex items-center justify-between">
                    <div><h3 className="text-2xl font-black text-slate-900 dark:text-white">Detalles del repositorio</h3><p className="mt-1 text-sm text-slate-500">Define cómo se mostrará tu proyecto en Devvia.</p></div>
                    {!editingProject && <button type="button" onClick={() => setRepoStage('files')} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"><ArrowLeft size={14} /> Volver al editor</button>}
                  </div>
                  {!editingProject && <div className="mb-5 rounded-xl border border-blue-500/20 bg-blue-500/5 px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{workspaceFiles.length} archivos listos para publicar</div>}
                  <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#101521] sm:p-8">
                    <label className="block space-y-2"><span className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('CATALOG.MODAL.NAME')}</span><input type="text" placeholder="my-awesome-project" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 dark:border-white/10 dark:bg-white/5 dark:text-white" value={newProject.nombre} onChange={e => setNewProject({ ...newProject, nombre: e.target.value })} /></label>
                    <label className="block space-y-2"><span className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('CATALOG.MODAL.DESC')}</span><textarea placeholder="Describe brevemente el objetivo del proyecto..." rows={4} className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-white/10 dark:bg-white/5 dark:text-white" value={newProject.descripcion} onChange={e => setNewProject({ ...newProject, descripcion: e.target.value })} /></label>
                    <div className="grid gap-5 sm:grid-cols-2">
                      <label className="block space-y-2"><span className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('CATALOG.MODAL.LANG')}</span><select className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-white/10 dark:bg-[#151a27] dark:text-white" value={newProject.lenguaje} onChange={e => setNewProject({ ...newProject, lenguaje: e.target.value })}><option value="TypeScript">TypeScript</option><option value="JavaScript">JavaScript</option><option value="HTML/CSS">HTML/CSS</option><option value="Otro">Otro</option></select></label>
                      <div className="space-y-2"><span className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('CATALOG.MODAL.VISIBILITY')}</span><div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-white/10 dark:bg-white/5"><button type="button" onClick={() => setNewProject({ ...newProject, publico: true })} className={`flex-1 rounded-lg px-3 py-2.5 text-xs font-bold transition ${newProject.publico ? 'bg-blue-600 text-white' : 'text-slate-500'}`}>{t('CATALOG.MODAL.PUBLIC')}</button><button type="button" onClick={() => setNewProject({ ...newProject, publico: false })} className={`flex-1 rounded-lg px-3 py-2.5 text-xs font-bold transition ${!newProject.publico ? 'bg-slate-700 text-white' : 'text-slate-500'}`}>{t('CATALOG.MODAL.PRIVATE')}</button></div></div>
                    </div>
                    <label className="block space-y-2"><span className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('CATALOG.MODAL.TAGS')}</span><input type="text" placeholder="React, TypeScript, UI" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-white/10 dark:bg-white/5 dark:text-white" value={newProject.tagsString} onChange={e => setNewProject({ ...newProject, tagsString: e.target.value })} /></label>
                  </div>
                  <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    <button type="button" onClick={() => { setShowCreateModal(false); resetState(); }} className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5">Cancelar</button>
                    <button type="button" onClick={handleCreateProject} disabled={isSaving || !newProject.nombre.trim() || !newProject.descripcion.trim() || (!editingProject && workspaceFiles.length === 0)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/20 transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-40">{isSaving ? <Activity size={17} className="animate-spin" /> : <Save size={17} />}{isSaving ? t('CATALOG.MODAL.SAVING') : t('CATALOG.MODAL.SUBMIT')}</button>
                  </div>
                </main>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

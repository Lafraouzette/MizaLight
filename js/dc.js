/* Miza Light — petit moteur de gabarits ({{ }}, sc-if, sc-for, dc-import) au-dessus de React 18. */
(function () {
  'use strict';
  var h = React.createElement;
  var registry = {};

  var EVENTS = {};
  ['Click', 'DoubleClick', 'Change', 'Input', 'Submit', 'KeyDown', 'KeyUp', 'KeyPress', 'Focus', 'Blur',
   'MouseEnter', 'MouseLeave', 'MouseDown', 'MouseUp', 'MouseMove', 'MouseOver', 'MouseOut',
   'PointerDown', 'PointerUp', 'PointerMove', 'PointerEnter', 'PointerLeave', 'TouchStart', 'TouchEnd',
   'TouchMove', 'Scroll', 'Wheel', 'Load', 'Error', 'AnimationEnd', 'TransitionEnd', 'ContextMenu']
    .forEach(function (e) { EVENTS['on' + e.toLowerCase()] = 'on' + e; });
  EVENTS.ondblclick = 'onDoubleClick';

  var ATTRS = {
    'class': 'className', 'for': 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength',
    minlength: 'minLength', autocomplete: 'autoComplete', autofocus: 'autoFocus', colspan: 'colSpan',
    rowspan: 'rowSpan', enctype: 'encType', inputmode: 'inputMode', spellcheck: 'spellCheck',
    crossorigin: 'crossOrigin', novalidate: 'noValidate', contenteditable: 'contentEditable',
    srcset: 'srcSet', playsinline: 'playsInline', autoplay: 'autoPlay', referrerpolicy: 'referrerPolicy',
    'xlink:href': 'xlinkHref', 'xml:space': 'xmlSpace', 'accept-charset': 'acceptCharset', 'http-equiv': 'httpEquiv'
  };
  var BOOL = { disabled: 1, checked: 1, hidden: 1, required: 1, readOnly: 1, multiple: 1, selected: 1, open: 1,
    autoFocus: 1, noValidate: 1, playsInline: 1, muted: 1, autoPlay: 1, loop: 1, controls: 1, reversed: 1 };
  var SKIP = { 'hint-size': 1, 'hint-placeholder-val': 1, 'hint-placeholder-count': 1 };

  function camel(s) { return s.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); }); }

  var HOLE_ONLY = /^\s*\{\{\s*([\s\S]+?)\s*\}\}\s*$/;
  var HOLE = /\{\{\s*([\s\S]+?)\s*\}\}/g;

  function lookup(path, scope) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (path === 'undefined') return undefined;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var m = /^(['"])(.*)\1$/.exec(path);
    if (m) return m[2];
    var parts = path.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }
  function str(v) { return v == null || v === false ? '' : String(v); }
  function evalAttr(raw, scope) {
    var m = HOLE_ONLY.exec(raw);
    if (m) return lookup(m[1], scope);
    if (raw.indexOf('{{') < 0) return raw;
    return raw.replace(HOLE, function (_, p) { return str(lookup(p, scope)); });
  }

  function parseStyle(s) {
    var out = {};
    if (!s) return out;
    var parts = [], depth = 0, cur = '';
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (c === '(') depth++;
      else if (c === ')') depth--;
      if (c === ';' && depth === 0) { parts.push(cur); cur = ''; } else cur += c;
    }
    parts.push(cur);
    parts.forEach(function (p) {
      var k = p.indexOf(':');
      if (k < 0) return;
      var name = p.slice(0, k).trim(), val = p.slice(k + 1).trim();
      if (!name) return;
      if (name.indexOf('--') !== 0) {
        if (name.indexOf('-ms-') === 0) name = 'ms-' + name.slice(4);
        else if (name[0] === '-') name = name.slice(1).replace(/^([a-z])/, function (c) { return c.toUpperCase(); });
        name = camel(name);
      }
      out[name] = val;
    });
    return out;
  }

  function propsFor(el, scope, isSvg) {
    var props = {};
    for (var i = 0; i < el.attributes.length; i++) {
      var a = el.attributes[i], name = a.name, raw = a.value;
      if (SKIP[name]) continue;
      var v = evalAttr(raw, scope);
      if (name === 'style') { props.style = typeof v === 'object' && v ? v : parseStyle(str(v)); continue; }
      if (EVENTS[name]) { if (typeof v === 'function') props[EVENTS[name]] = v; continue; }
      if (name === 'ref') { if (v) props.ref = v; continue; }
      var key;
      if (ATTRS[name]) key = ATTRS[name];
      else if (name.indexOf('aria-') === 0 || name.indexOf('data-') === 0) key = name;
      else if (isSvg && name.indexOf('-') > 0) key = camel(name);
      else key = name;
      if (BOOL[key] && v === '') v = true;
      props[key] = v;
    }
    return props;
  }

  function children(node, scope, inSvg) {
    var out = [];
    for (var c = node.firstChild; c; c = c.nextSibling) {
      var r = build(c, scope, inSvg);
      if (r === null || r === undefined) continue;
      out.push(r);
    }
    return out;
  }
  function keyed(list) {
    return list.map(function (x, i) {
      return (x && typeof x === 'object' && x.$$typeof && x.key == null) ? React.cloneElement(x, { key: i }) : x;
    });
  }

  function build(node, scope, inSvg) {
    if (node.nodeType === 3) {
      var t = node.nodeValue;
      if (t.indexOf('{{') < 0) return t;
      var m = HOLE_ONLY.exec(t);
      if (m && t.trim() === t) { var v = lookup(m[1], scope); return v == null || v === false ? null : (typeof v === 'object' ? null : v); }
      return t.replace(HOLE, function (_, p) { return str(lookup(p, scope)); });
    }
    if (node.nodeType !== 1) return null;
    var tag = node.localName;
    if (tag === 'helmet') return null;
    if (tag === 'sc-if') {
      if (!evalAttr(node.getAttribute('value') || '', scope)) return null;
      return h.apply(null, [React.Fragment, null].concat(keyed(children(node, scope, inSvg))));
    }
    if (tag === 'sc-for') {
      var list = evalAttr(node.getAttribute('list') || '', scope) || [];
      var as = node.getAttribute('as') || 'item';
      return h.apply(null, [React.Fragment, null].concat(list.map(function (item, i) {
        var s = Object.create(scope); s[as] = item; s.$index = i;
        return h.apply(null, [React.Fragment, { key: (item && item.id != null) ? item.id : i }].concat(keyed(children(node, s, inSvg))));
      })));
    }
    if (tag === 'dc-import') {
      var Comp = registry[node.getAttribute('name')];
      if (!Comp) return null;
      var p = {};
      for (var i = 0; i < node.attributes.length; i++) {
        var a = node.attributes[i];
        if (a.name === 'name' || SKIP[a.name]) continue;
        p[camel(a.name)] = evalAttr(a.value, scope);
      }
      return h(Comp, Object.assign({}, Comp.__defaults, p));
    }
    var svg = inSvg || tag === 'svg';
    var props = propsFor(node, scope, svg);
    if (tag === 'textarea') {
      var txt = node.textContent;
      if (txt && props.value === undefined) props.defaultValue = txt;
      return h(tag, props);
    }
    var kids = children(node, scope, svg && tag !== 'foreignObject');
    return h.apply(null, [tag, props].concat(keyed(kids)));
  }

  class DCLogic extends React.Component {
    renderVals() { return {}; }
    render() {
      var vals = this.renderVals() || {};
      var tpl = this.constructor.__tpl;
      return h.apply(null, [React.Fragment, null].concat(keyed(children(tpl, vals, false))));
    }
  }
  window.DCLogic = DCLogic;

  window.DC = {
    register: function (name, Comp, templateId, defaults) {
      var t = document.getElementById(templateId);
      var root = t.content.querySelector('x-dc') || t.content;
      Comp.__tpl = root;
      Comp.__defaults = defaults || {};
      registry[name] = Comp;
      return Comp;
    },
    mount: function (name, el) {
      var Comp = registry[name];
      ReactDOM.createRoot(el).render(h(Comp, Object.assign({}, Comp.__defaults)));
    }
  };
})();

// ../src/reference.ts
var DIR_EXP = 0;
var DIR_MODS = 2;
var DIR_OP = 3;
var DIR_KEBAB = 4;
var DIR_FULL = 5;
var SYS_CODE = "*com";
var FILE_POSTFIX = ".html";
var DIR_POSTFIX = ".starcom";
var CONSTRUCTOR = "constructor";
var ATTRIBUTE_CHANGED = "attributeChangedCallback";
var CONNECTED = "connectedCallback";
var DISCONNECTED = "disconnectedCallback";
var STATIC_FORM_ASSOCIATED = "formAssociated";
var STATIC_OBSERVED_ATTRIBUTES = "observedAttributes";

// ../src/common.ts
var isBoolean = (v) => typeof v === "boolean";
var isNumber = (v) => typeof v === "number";
var isString = (v) => typeof v === "string";
var isSymbol = (v) => typeof v === "symbol";
var isAsyncFunction = (v) => v?.constructor?.name === "AsyncFunction";
var isFunction = (v) => typeof v === "function";
var isArray = Array.isArray;
var isObject = (v) => typeof v === "object" && v !== null && !isArray(v);
var isElement = (v) => v?.nodeType === 1;
var isShadowRoot = (v) => v instanceof ShadowRoot;
var isMetaElement = (v) => v?.nodeName === "META";
var isTemplateElement = (v) => v?.nodeName === "TEMPLATE";
var ObjectAssign = Object.assign;
var ObjectKeys = Object.keys;
var ObjectValues = Object.values;
var ObjectEntries = Object.entries;
var ObjectFromEntries = Object.fromEntries;
var ObjectDefineProperty = Object.defineProperty;
var ArrayFrom = Array.from;
var PromiseResolve = Promise.resolve.bind(Promise);
var logWarn = console.warn.bind(console);
var createElement = document.createElement.bind(document);
var safeNodeName = (node) => node.nodeName.toLowerCase();
var ObjectEntriesEach = (obj, each) => ObjectEntries(obj).forEach(each);
var reComponentPath = new RegExp(`.*?(([a-z]+)(-[a-z0-9]+)+)(${FILE_POSTFIX}|${DIR_POSTFIX})$`);
var isValidComponentPath = (path) => reComponentPath.test(path);
var isValidComponentName = (v) => /^[a-z]+(\-[a-z0-9]+)+$/.test(v.toLowerCase());
var isSimplePath = (v) => v.startsWith("./") || v.startsWith("/");
var isUserKey = (k) => k !== CONSTRUCTOR && !k.startsWith("$");
var attrToggled = (el, name) => el.hasAttribute(name) ?? false;
var pullAttr = (el, name) => {
  let val = el.getAttribute(name);
  if (val != null) {
    el.removeAttribute(name);
    val = val.trim();
  }
  return val;
};
var attributeEntries = (el) => ArrayFrom(el.attributes).map(({ name, value }) => [name, value]);
var uniqueArr = (...arrArr) => [...new Set(arrArr.flat())];
var cloneTemplateContent = (tpl) => tpl.content.cloneNode(true);
var queryAll = (root, selector) => ArrayFrom(root.querySelectorAll(selector) ?? []);
var getTopLevelChildren = (container, ...tags) => ArrayFrom(container.children).filter((el) => tags.includes(safeNodeName(el)));
var camelToKebab = (v) => v.replace(/([A-Z])/g, "-$1").toLowerCase();
var kebabToCamel = (v) => v.replace(/-./g, (m) => m[1].toUpperCase());
var split = (v, s = " ") => v.split(s).filter((c) => c);
var hashContent = (tpl) => {
  const div = createElement("div");
  div.appendChild(cloneTemplateContent(tpl));
  return ArrayFrom(div.innerHTML).reduce((hash, char) => char.charCodeAt(0) + (hash << 6) + (hash << 16) - hash, 0);
};
var createDocumentFragment = (text) => {
  const tpl = createElement("template");
  tpl.innerHTML = text;
  return tpl.content;
};
var deleteRange = (start, end, inclusive) => {
  const range = new Range();
  if (inclusive) {
    range.setStartBefore(start);
    range.setEndAfter(end);
  } else {
    range.setStartAfter(start);
    range.setEndBefore(end);
  }
  range.deleteContents();
};
var observeMutations = (target, callback) => new MutationObserver(callback).observe(target, {
  childList: true,
  subtree: true
});
var isPromisePending = (p) => {
  const t = {};
  return Promise.race([p, t]).then(
    (v) => v === t,
    () => false
  );
};

// ../src/directive.ts
var getDirectives = (el, reFilter) => attributeEntries(el).filter(([k]) => reFilter?.test(k) ?? true).map((item) => createDirectiveDefinition(...item)).filter((def) => !!def);
var pullDir = (el, key) => {
  const attr = pullAttr(el, key);
  if (attr !== null) {
    return createDirectiveDefinition(key, attr);
  }
};
var KEBAB = "[a-z]+(-[a-z0-9]+)*";
var reDirectiveExpand = new RegExp(String.raw`^(?<op>\*[a-z]+)|(?<op>\$|\$--|\$%%|\$!!|--|%%|!!|@|\?|\||\|%%|\|!!|##|#|\(\))(?<kebab>${KEBAB})?(?<mods>(\.[a-z0-9\(\)]+)*)$`);
var reMod = /^\.(?<mod>[a-z]+)((?:\()(?<arg>[a-z0-9]+)(?:\)))?$/g;
var createDirectiveDefinition = (full, exp) => {
  const match = full.match(reDirectiveExpand);
  if (match) {
    const { op, kebab, mods: modsRaw = "" } = match.groups;
    const mods = /* @__PURE__ */ new Map();
    for (const modMatch of modsRaw.matchAll(reMod)) {
      const { mod, arg } = modMatch.groups;
      mods.set(mod, arg);
    }
    return [
      exp.trim(),
      kebab ? kebabToCamel(kebab) : void 0,
      mods,
      op,
      kebab,
      full
    ];
  }
};

// ../src/plugin_manager.ts
var plugin_manager_default = (plugins) => {
  const provide = (key, builderParams) => plugins.flatMap((p) => p[key]?.(builderParams) ?? []);
  return {
    async start(man) {
      await Promise.all(plugins.map((v) => v.start?.(man)));
    },
    async parse(params) {
      for (const p of plugins) await p.parse?.(params);
    },
    async define(params) {
      for (const p of plugins) await p.define?.(params);
    },
    construct(params) {
      plugins.forEach((p) => p.construct?.(params));
    },
    [ATTRIBUTE_CHANGED](builder, params) {
      provide(ATTRIBUTE_CHANGED, builder).map(async (f) => await f(...params));
    },
    [CONNECTED](builder) {
      provide(CONNECTED, builder).map(async (f) => await f());
    },
    [DISCONNECTED](builder) {
      provide(DISCONNECTED, builder).map(async (f) => await f());
    }
    // [FORM_ASSOCIATED](builder: PluginCallbackBuilderParams, params: Parameters<FormAssociatedCallback>) {
    //   provide<FormAssociatedCallback>(FORM_ASSOCIATED, builder).map(async f => await f(...params))
    // },
    // [FORM_DISABLED](builder: PluginCallbackBuilderParams, params: Parameters<FormDisabledCallback>) {
    //   provide<FormDisabledCallback>(FORM_DISABLED, builder).map(async f => await f(...params))
    // },
    // [FORM_RESET](builder: PluginCallbackBuilderParams) {
    //   provide<FormResetCallback>(FORM_RESET, builder).map(async f => await f())
    // },
    // [FORM_STATE_RESTORE](builder: PluginCallbackBuilderParams, params: Parameters<FormStateRestoreCallback>) {
    //   provide<FormStateRestoreCallback>(FORM_STATE_RESTORE, builder).map(async f => await f(...params))
    // },
  };
};

// ../src/component_manager.ts
var AUTO_NAME_PREFIX = "starcom";
var component_manager_default = (pluginsRaw) => {
  const plugins = plugin_manager_default(pluginsRaw);
  const idents = {};
  const lazy = {};
  const defineActual = (name, path, tpl) => {
    delete lazy?.[name];
    return defineComponent(man, plugins, { name, path, tpl });
  };
  const man = {
    lazy,
    async start() {
      if (document.readyState === "loading") {
        await new Promise((resolve) => document.addEventListener("DOMContentLoaded", resolve));
      }
      return plugins.start(man);
    },
    has(name) {
      name = name.toLowerCase();
      return name in idents || !!customElements.get(name);
    },
    resolve(url) {
      const matches = reComponentPath.exec(url);
      if (!matches) {
        throw Error(`Resolve '${url}'`);
      }
      const [, name, , , postfix] = matches;
      if (postfix === DIR_POSTFIX) {
        url += `/${name}${FILE_POSTFIX}`;
      }
      return {
        name,
        path: import.meta.resolve(url)
      };
    },
    // Define a component by name.  If name is null then create a name based upon the hash of the template contents.
    async define(name, tpl) {
      name = name ? name.toLowerCase() : `${AUTO_NAME_PREFIX}-${hashContent(tpl)}`;
      return idents[name] ??= defineActual(name, "", tpl);
    },
    // Import a component.  Providing the optional template argument prevents a fetch operation.  This is useful
    // for inlining components on the server (with a plugin providing this functionality).  The URL is useful in
    // this case for allowing relative imports according to the public web path of the component.
    async get(url, tpl) {
      try {
        const { name, path } = man.resolve(url);
        tpl ??= await fetchTemplate(path);
        return idents[name] ??= defineActual(name, path, tpl);
      } catch (e) {
        console.error(e);
      }
    }
  };
  return man;
};
var fetchTemplate = async (path) => {
  const res = await fetch(path);
  if (!res.ok) {
    throwFetchError(path, `Status ${res.status}`);
  }
  if (!res.headers.get("Content-Type")?.startsWith("text/html")) {
    throwFetchError(path, "Content-Type is not text/html");
  }
  const text = await res.text();
  if (text.startsWith("<!DOCTYPE")) {
    throwFetchError(path, "Content started with <!DOCTYPE");
  }
  const tpl = createElement("template");
  tpl.innerHTML = text;
  return tpl;
};
var throwFetchError = (path, reason) => {
  throw new Error(`Component '${path}', ${reason}`);
};
var defineComponent = async (man, plugins, def) => {
  const { name, tpl } = def;
  const frag = cloneTemplateContent(tpl);
  await plugins.parse({ man, def, frag });
  const [Raw, exports, params] = await processFragment(frag);
  const modes = {};
  for (const dir of ArrayFrom(params)) {
    const [exp, camel, , op] = dir;
    if (op === "+" && camel) {
      params.delete(dir);
      modes[camel] = exp;
    }
  }
  const Com = createComponentConstructor(
    man,
    plugins,
    def,
    Raw,
    frag,
    {
      mode: modes?.mode ?? "closed",
      slotAssignment: modes?.slotAssignment ?? void 0,
      delegatesFocus: "delegatesFocus" in modes
    },
    {
      internals: "internals" in modes
    }
  );
  await plugins.define({ man, Com, Raw, frag, exports, params });
  customElements.define(name, Com, {
    extends: modes?.extends ?? void 0
  });
  return def;
};
var processFragment = async (frag) => {
  const script = frag.querySelector("script");
  script?.remove();
  const blobURL = URL.createObjectURL(
    new Blob([script?.text ?? ""], { type: "text/javascript" })
  );
  const module = await import(
    /* @vite-ignore */
    blobURL
  );
  URL.revokeObjectURL(blobURL);
  const {
    default: Raw = class extends HTMLElement {
    },
    ...exports
  } = module;
  const paramArr = getTopLevelChildren(frag, "param").flatMap((el) => {
    el.remove();
    return getDirectives(el);
  });
  return [Raw, exports, new Set(paramArr)];
};
var createComponentConstructor = (man, plugins, def, Raw, frag, shadowRootOpts, webComponentOpts) => {
  const Com = class extends Raw {
    static [STATIC_FORM_ASSOCIATED] = Raw[STATIC_FORM_ASSOCIATED] ?? false;
    static [STATIC_OBSERVED_ATTRIBUTES] = [...Raw[STATIC_OBSERVED_ATTRIBUTES] ?? []];
    static def = def;
    _root = this.attachShadow(shadowRootOpts);
    _internals = webComponentOpts.internals ? this.attachInternals() : void 0;
    constructor() {
      super();
      this._root.append(frag.cloneNode(true));
      plugins.construct({
        man,
        Com,
        Raw,
        el: this,
        root: this._root
      });
    }
    async [ATTRIBUTE_CHANGED](...params) {
      plugins[ATTRIBUTE_CHANGED](this.#params, params);
      await super[ATTRIBUTE_CHANGED]?.(...params);
    }
    async [CONNECTED]() {
      plugins[CONNECTED](this.#params);
      await super[CONNECTED]?.();
    }
    async [DISCONNECTED]() {
      plugins[DISCONNECTED](this.#params);
      await super[DISCONNECTED]?.();
    }
    // async [FORM_ASSOCIATED](...params: Parameters<FormAssociatedCallback>) {
    //   plugins[FORM_ASSOCIATED](this.#params, params)
    //   await super[FORM_ASSOCIATED]?.(...params)
    // }
    // async [FORM_DISABLED](...params: Parameters<FormDisabledCallback>) {
    //   plugins[FORM_DISABLED](this.#params, params)
    //   await super[FORM_DISABLED]?.(...params)
    // }
    // async [FORM_RESET]() {
    //   plugins[FORM_RESET](this.#params)
    //   await super[FORM_RESET]?.()
    // }
    // async [FORM_STATE_RESTORE](...params: Parameters<FormStateRestoreCallback>) {
    //   plugins[FORM_STATE_RESTORE](this.#params, params)
    //   await super[FORM_STATE_RESTORE]?.(...params)
    // }
    get #params() {
      return {
        Com,
        Raw,
        man,
        el: this,
        root: this._root
      };
    }
  };
  return Com;
};

// ../src/PluginCore.ts
var PluginCore_default = {
  async define({
    Raw: { prototype: rawProto },
    exports
  }) {
    for (const k in exports) {
      if (isUserKey(k)) {
        rawProto[k] = exports[k];
      }
    }
  },
  construct({ el, root }) {
    ObjectAssign(el, {
      $querySelector: (v) => root.querySelector(v),
      $querySelectorAll: (v) => queryAll(root, v)
    });
  }
};

// ../src/PluginDOM.ts
var PluginDOM_default = {
  async start(man) {
    await processTemplates(man, queryForTemplates(document));
    observeMutations(
      document,
      (muts) => processTemplates(
        man,
        [...muts].flatMap((v) => [...v.addedNodes]).filter(isElement).flatMap(
          (el) => isTemplateElement(el) && el.hasAttribute(SYS_CODE) ? el : queryForTemplates(el)
        )
      )
    );
  },
  async parse({ man, frag }) {
    await processTemplates(man, queryForTemplates(frag));
  }
};
var queryForTemplates = (root) => queryAll(root, `template[${CSS.escape(SYS_CODE)}]`);
var templateHandler = (tplArr, fn) => Promise.all(tplArr.map((tpl) => fn(tpl)));
var processTemplates = async (man, tplArr) => templateHandler(tplArr, async (tpl) => {
  const ref = tpl.getAttribute(SYS_CODE);
  if (ref) {
    tpl.remove();
    const method = isValidComponentName(ref) ? man.define : man.get;
    await method(ref, tpl);
  } else {
    const ident = await man.define(null, tpl);
    if (ident) {
      tpl.replaceWith(createElement(ident.name));
    }
  }
});

// ../src/PluginRelative.ts
var PluginRelative_default = {
  async parse({
    frag,
    def: { path }
  }) {
    const callback = (_, keyword, quote, innerPath) => keyword + quote + new URL(innerPath, new URL("", path)) + quote;
    for (const script of queryAll(frag, "script")) {
      script.text = script.text.replace(
        /(import|from)\s*("|')(\.{0,2}\/.*?[^\\])\2/g,
        callback
      );
    }
    for (const style of queryAll(frag, "style")) {
      style.innerHTML = style.innerHTML.replace(
        /(@import)\s*("|')(\.{0,2}\/.*?[^\\])\2/g,
        callback
      );
    }
  }
};

// ../src/PluginImport.ts
var PluginImport_default = {
  async parse({ man, frag }) {
    await importTopLevelElements(man, ArrayFrom(frag.children));
  },
  construct({ man, el, root }) {
    const processUndefinedElements = async (undefArr) => undefArr.forEach((el2) => {
      const item = man.lazy[safeNodeName(el2)];
      if (item) {
        man.get(item.path);
      }
    });
    const queryForUndefined = (root2) => {
      const arr = queryAll(root2, ":not(:defined)");
      const nodeName = safeNodeName(root2);
      if (isValidComponentName(nodeName) && !man.has(nodeName)) {
        arr.push(root2);
      }
      return arr;
    };
    el.$import = async (ref) => {
      if (isString(ref)) {
        return man.get(ref);
      }
      if (ref instanceof HTMLSlotElement) {
        const dataArr = importTopLevelElements(
          man,
          ref.assignedElements?.() ?? ref.children
        );
        processUndefinedElements(queryForUndefined(root));
        return dataArr;
      }
    };
    observeMutations(
      root,
      (muts) => processUndefinedElements(
        [...muts].flatMap((v) => [...v.addedNodes]).filter(isElement).flatMap((el2) => queryForUndefined(el2))
      )
    );
  }
};
var importTopLevelElements = async (man, elArr) => {
  let urlPrefix = "";
  let lazy = false;
  return elArr.flatMap((el) => {
    switch (safeNodeName(el)) {
      case "base":
        el.remove();
        urlPrefix = el.getAttribute("href") ?? "";
        lazy = attrToggled(el, "lazy");
        break;
      case "source":
        el.remove();
        const src = el.getAttribute("src");
        if (src) {
          const ident = man.resolve(urlPrefix + src);
          const { name, path } = ident;
          if (!man.has(name)) {
            if (lazy || attrToggled(el, "lazy")) {
              man.lazy[name] = ident;
            } else {
              man.get(path);
            }
          }
          return {
            ident,
            attributes: ObjectFromEntries(attributeEntries(el))
          };
        }
    }
    return [];
  });
};

// ../src/PluginStyle.ts
var sheets;
var PluginStyle_default = {
  async start(_man) {
    sheets = await loadSheets();
  },
  construct({ root }) {
    root.adoptedStyleSheets.push(...sheets);
  }
};
var loadSheets = async () => {
  const loading = queryForStyles(document.head).map(
    async (el) => el.sheet ?? new Promise((resolve, reject) => {
      el.addEventListener("load", () => resolve(el.sheet), false);
      el.addEventListener("error", () => reject(new Error("theme loading")), false);
    })
  );
  return (await Promise.allSettled(loading)).filter((v) => v?.status === "fulfilled").map((v) => v.value).map((domSheet) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(ArrayFrom(domSheet.cssRules).map((v) => v.cssText).join(" "));
    return sheet;
  });
};
var queryForStyles = (root) => {
  const selector = ["STYLE", "LINK"].map((k) => `${k}[${CSS.escape(SYS_CODE)}]`).join(",");
  return queryAll(root, selector);
};

// ../src/PluginReactive/alien-signals/system.ts
function createReactiveSystem({
  update,
  notify,
  unwatched
}) {
  return {
    link: link2,
    unlink: unlink2,
    propagate: propagate2,
    checkDirty: checkDirty2,
    shallowPropagate: shallowPropagate2
  };
  function link2(dep, sub, version) {
    const prevDep = sub.depsTail;
    if (prevDep !== void 0 && prevDep.dep === dep) {
      return;
    }
    const nextDep = prevDep !== void 0 ? prevDep.nextDep : sub.deps;
    if (nextDep !== void 0 && nextDep.dep === dep) {
      nextDep.version = version;
      sub.depsTail = nextDep;
      return;
    }
    const prevSub = dep.subsTail;
    if (prevSub !== void 0 && prevSub.version === version && prevSub.sub === sub) {
      return;
    }
    const newLink = sub.depsTail = dep.subsTail = {
      version,
      dep,
      sub,
      prevDep,
      nextDep,
      prevSub,
      nextSub: void 0
    };
    if (nextDep !== void 0) {
      nextDep.prevDep = newLink;
    }
    if (prevDep !== void 0) {
      prevDep.nextDep = newLink;
    } else {
      sub.deps = newLink;
    }
    if (prevSub !== void 0) {
      prevSub.nextSub = newLink;
    } else {
      dep.subs = newLink;
    }
  }
  function unlink2(link3, sub = link3.sub) {
    const { dep, prevDep, nextDep, nextSub, prevSub } = link3;
    if (nextDep !== void 0) {
      nextDep.prevDep = prevDep;
    } else {
      sub.depsTail = prevDep;
    }
    if (prevDep !== void 0) {
      prevDep.nextDep = nextDep;
    } else {
      sub.deps = nextDep;
    }
    if (nextSub !== void 0) {
      nextSub.prevSub = prevSub;
    } else {
      dep.subsTail = prevSub;
    }
    if (prevSub !== void 0) {
      prevSub.nextSub = nextSub;
    } else if ((dep.subs = nextSub) === void 0) {
      unwatched(dep);
    }
    return nextDep;
  }
  function propagate2(link3, innerWrite) {
    let next = link3.nextSub;
    let stack;
    top: do {
      const sub = link3.sub;
      let flags = sub.flags;
      if (!(flags & (4 /* RecursedCheck */ | 8 /* Recursed */ | 16 /* Dirty */ | 32 /* Pending */))) {
        sub.flags = flags | 32 /* Pending */;
        if (innerWrite) {
          sub.flags |= 8 /* Recursed */;
        }
      } else if (!(flags & (4 /* RecursedCheck */ | 8 /* Recursed */))) {
        flags = 0 /* None */;
      } else if (!(flags & 4 /* RecursedCheck */)) {
        sub.flags = flags & ~8 /* Recursed */ | 32 /* Pending */;
      } else if (!(flags & (16 /* Dirty */ | 32 /* Pending */)) && isValidLink(link3, sub)) {
        sub.flags = flags | (8 /* Recursed */ | 32 /* Pending */);
        flags &= 1 /* Mutable */;
      } else {
        flags = 0 /* None */;
      }
      if (flags & 2 /* Watching */) {
        notify(sub);
      }
      if (flags & 1 /* Mutable */) {
        const subSubs = sub.subs;
        if (subSubs !== void 0) {
          const nextSub = (link3 = subSubs).nextSub;
          if (nextSub !== void 0) {
            stack = { value: next, prev: stack };
            next = nextSub;
          }
          continue;
        }
      }
      if ((link3 = next) !== void 0) {
        next = link3.nextSub;
        continue;
      }
      while (stack !== void 0) {
        link3 = stack.value;
        stack = stack.prev;
        if (link3 !== void 0) {
          next = link3.nextSub;
          continue top;
        }
      }
      break;
    } while (true);
  }
  function checkDirty2(link3, sub) {
    let stack;
    let checkDepth = 0;
    let dirty = false;
    top: do {
      const dep = link3.dep;
      const flags = dep.flags;
      if (sub.flags & 16 /* Dirty */) {
        dirty = true;
      } else if ((flags & (1 /* Mutable */ | 16 /* Dirty */)) === (1 /* Mutable */ | 16 /* Dirty */)) {
        const subs = dep.subs;
        if (update(dep)) {
          if (subs.nextSub !== void 0) {
            shallowPropagate2(subs);
          }
          dirty = true;
        }
      } else if ((flags & (1 /* Mutable */ | 32 /* Pending */)) === (1 /* Mutable */ | 32 /* Pending */)) {
        stack = { value: link3, prev: stack };
        link3 = dep.deps;
        sub = dep;
        ++checkDepth;
        continue;
      }
      if (!dirty) {
        const nextDep = link3.nextDep;
        if (nextDep !== void 0) {
          link3 = nextDep;
          continue;
        }
      }
      while (checkDepth--) {
        link3 = stack.value;
        stack = stack.prev;
        if (dirty) {
          const subs = sub.subs;
          if (update(sub)) {
            if (subs.nextSub !== void 0) {
              shallowPropagate2(subs);
            }
            sub = link3.sub;
            continue;
          }
          dirty = false;
        } else {
          sub.flags &= ~32 /* Pending */;
        }
        sub = link3.sub;
        const nextDep = link3.nextDep;
        if (nextDep !== void 0) {
          link3 = nextDep;
          continue top;
        }
      }
      return dirty && !!sub.flags;
    } while (true);
  }
  function shallowPropagate2(link3) {
    do {
      const sub = link3.sub;
      const flags = sub.flags;
      if ((flags & (32 /* Pending */ | 16 /* Dirty */)) === 32 /* Pending */) {
        sub.flags = flags | 16 /* Dirty */;
        if ((flags & (2 /* Watching */ | 4 /* RecursedCheck */)) === 2 /* Watching */) {
          notify(sub);
        }
      }
    } while ((link3 = link3.nextSub) !== void 0);
  }
  function isValidLink(checkLink, sub) {
    let link3 = sub.depsTail;
    while (link3 !== void 0) {
      if (link3 === checkLink) {
        return true;
      }
      link3 = link3.prevDep;
    }
    return false;
  }
}

// ../src/PluginReactive/alien-signals/index.ts
var cycle = 0;
var runDepth = 0;
var batchDepth = 0;
var notifyIndex = 0;
var queuedLength = 0;
var activeSub;
var queued = [];
var {
  link,
  unlink,
  propagate,
  checkDirty,
  shallowPropagate
} = createReactiveSystem({
  update(node) {
    if ("getter" in node) {
      return updateComputed(node);
    }
    if ("currentValue" in node) {
      return updateSignal(node);
    }
    node.flags = 1 /* Mutable */;
    return true;
  },
  notify(effect2) {
    let insertIndex = queuedLength;
    let firstInsertedIndex = insertIndex;
    do {
      queued[insertIndex++] = effect2;
      effect2.flags &= ~2 /* Watching */;
      effect2 = effect2.subs?.sub;
      if (effect2 === void 0 || !(effect2.flags & 2 /* Watching */)) {
        break;
      }
    } while (true);
    queuedLength = insertIndex;
    while (firstInsertedIndex < --insertIndex) {
      const left = queued[firstInsertedIndex];
      queued[firstInsertedIndex++] = queued[insertIndex];
      queued[insertIndex] = left;
    }
  },
  unwatched(node) {
    if (!(node.flags & 1 /* Mutable */)) {
      effectScopeOper.call(node);
    } else if (node.depsTail !== void 0) {
      node.depsTail = void 0;
      node.flags = 1 /* Mutable */ | 16 /* Dirty */;
      purgeDeps(node);
    }
  }
});
function setActiveSub(sub) {
  const prevSub = activeSub;
  activeSub = sub;
  return prevSub;
}
function signal(initialValue) {
  return signalOper.bind({
    currentValue: initialValue,
    pendingValue: initialValue,
    subs: void 0,
    subsTail: void 0,
    flags: 1 /* Mutable */
  });
}
function computed(getter) {
  return computedOper.bind({
    value: void 0,
    subs: void 0,
    subsTail: void 0,
    deps: void 0,
    depsTail: void 0,
    flags: 0 /* None */,
    getter
  });
}
function effect(fn) {
  const e = {
    fn,
    cleanup: void 0,
    subs: void 0,
    subsTail: void 0,
    deps: void 0,
    depsTail: void 0,
    flags: 2 /* Watching */ | 4 /* RecursedCheck */
  };
  const prevSub = setActiveSub(e);
  if (prevSub !== void 0) {
    link(e, prevSub, 0);
  }
  try {
    ++runDepth;
    e.cleanup = e.fn();
  } finally {
    --runDepth;
    activeSub = prevSub;
    e.flags &= ~4 /* RecursedCheck */;
  }
  return effectOper.bind(e);
}
function trigger(fn) {
  const sub = {
    deps: void 0,
    depsTail: void 0,
    flags: 2 /* Watching */
  };
  const prevSub = setActiveSub(sub);
  try {
    fn();
  } finally {
    activeSub = prevSub;
    sub.flags = 0 /* None */;
    let link2 = sub.deps;
    while (link2 !== void 0) {
      const dep = link2.dep;
      link2 = unlink(link2, sub);
      const subs = dep.subs;
      if (subs !== void 0) {
        propagate(subs, !!runDepth);
        shallowPropagate(subs);
      }
    }
    if (!batchDepth) {
      flush();
    }
  }
}
function updateComputed(c) {
  c.depsTail = void 0;
  c.flags = 1 /* Mutable */ | 4 /* RecursedCheck */;
  const prevSub = setActiveSub(c);
  try {
    ++cycle;
    ++runDepth;
    const oldValue = c.value;
    return oldValue !== (c.value = c.getter(oldValue));
  } finally {
    --runDepth;
    activeSub = prevSub;
    c.flags &= ~4 /* RecursedCheck */;
    purgeDeps(c);
  }
}
function updateSignal(s) {
  s.flags = 1 /* Mutable */;
  return s.currentValue !== (s.currentValue = s.pendingValue);
}
function run(e) {
  const flags = e.flags;
  if (flags & 16 /* Dirty */ || flags & 32 /* Pending */ && checkDirty(e.deps, e)) {
    if (e.cleanup) {
      runCleanup(e);
      if (!e.flags) {
        return;
      }
    }
    e.depsTail = void 0;
    e.flags = 2 /* Watching */ | 4 /* RecursedCheck */;
    const prevSub = setActiveSub(e);
    try {
      ++cycle;
      ++runDepth;
      e.cleanup = e.fn();
    } finally {
      --runDepth;
      activeSub = prevSub;
      e.flags &= ~4 /* RecursedCheck */;
      purgeDeps(e);
    }
  } else if (e.flags) {
    e.flags = 2 /* Watching */;
  }
}
function flush() {
  try {
    while (notifyIndex < queuedLength) {
      const effect2 = queued[notifyIndex];
      queued[notifyIndex++] = void 0;
      run(effect2);
    }
  } finally {
    while (notifyIndex < queuedLength) {
      const effect2 = queued[notifyIndex];
      queued[notifyIndex++] = void 0;
      effect2.flags |= 2 /* Watching */ | 8 /* Recursed */;
    }
    notifyIndex = 0;
    queuedLength = 0;
  }
}
function computedOper() {
  const flags = this.flags;
  if (flags & 16 /* Dirty */ || flags & 32 /* Pending */ && (checkDirty(this.deps, this) || (this.flags = flags & ~32 /* Pending */, false))) {
    if (updateComputed(this)) {
      const subs = this.subs;
      if (subs !== void 0) {
        shallowPropagate(subs);
      }
    }
  } else if (!flags) {
    this.flags = 1 /* Mutable */ | 4 /* RecursedCheck */;
    const prevSub = setActiveSub(this);
    try {
      ++runDepth;
      this.value = this.getter();
    } finally {
      --runDepth;
      activeSub = prevSub;
      this.flags &= ~4 /* RecursedCheck */;
    }
  }
  const sub = activeSub;
  if (sub !== void 0) {
    link(this, sub, cycle);
  }
  return this.value;
}
function signalOper(...value) {
  if (value.length) {
    if (this.pendingValue !== (this.pendingValue = value[0])) {
      this.flags = 1 /* Mutable */ | 16 /* Dirty */;
      const subs = this.subs;
      if (subs !== void 0) {
        propagate(subs, !!runDepth);
        if (!batchDepth) {
          flush();
        }
      }
    }
  } else {
    if (this.flags & 16 /* Dirty */) {
      if (updateSignal(this)) {
        const subs = this.subs;
        if (subs !== void 0) {
          shallowPropagate(subs);
        }
      }
    }
    const sub = activeSub;
    if (sub !== void 0) {
      link(this, sub, cycle);
    }
    return this.currentValue;
  }
}
function runCleanup(e) {
  const cleanup = e.cleanup;
  e.cleanup = void 0;
  const prevSub = activeSub;
  activeSub = void 0;
  try {
    cleanup();
  } finally {
    activeSub = prevSub;
  }
}
function effectOper() {
  if (this.cleanup) {
    runCleanup(this);
  }
  effectScopeOper.call(this);
}
function effectScopeOper() {
  this.depsTail = void 0;
  this.flags = 0 /* None */;
  purgeDeps(this);
  const sub = this.subs;
  if (sub !== void 0) {
    unlink(sub);
  }
}
function purgeDeps(sub) {
  const depsTail = sub.depsTail;
  let dep = depsTail !== void 0 ? depsTail.nextDep : sub.deps;
  while (dep !== void 0) {
    dep = unlink(dep, sub);
  }
}

// ../src/PluginReactive/reference.ts
var STORE_MOD_VAR = "var";
var STORE_MOD_CALC = "calc";
var STORE_MOD_SYNC = "sync";
var STORE_MOD_SAVE = "save";
var storeMods = /* @__PURE__ */ new Set([STORE_MOD_VAR, STORE_MOD_CALC, STORE_MOD_SYNC, STORE_MOD_SAVE]);
var TEXT_MOD_APPEND = "append";
var TEXT_MOD_PREPEND = "prepend";
var STORE_DEFAULT_INDEX = /* @__PURE__ */ Symbol();

// ../src/PluginReactive/expression.ts
var simplePathRE = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\['[^']*?']|\["[^"]*?"]|\[\d+]|\[[A-Za-z_$][\w$]*])*$/;
var evaluate = (exp, $data, other) => {
  const params = { ...other, $data };
  try {
    const fn = new Function(...ObjectKeys(params), `with($data) { return ${exp}; }`);
    return fn(...ObjectValues(params));
  } catch (err) {
    console.error("[run] ", exp, err);
  }
};

// ../src/PluginReactive/utils.ts
var contextableParent = (el) => el?.parentNode;
var nextWalkable = (el) => el.nextElementSibling;
var parentAndAnchor = (el, dir) => {
  const parent = contextableParent(el);
  const anchor = new Comment(dir?.[DIR_OP] ?? "");
  if (parent) {
    parent.insertBefore(anchor, el);
  }
  return [parent, anchor];
};
var makeElementAs = (el, tagName) => {
  const tag = createElement(tagName);
  attributeEntries(el).forEach((e) => tag.setAttribute(...e));
  if (isTemplateElement(el)) {
    tag.append(el.cloneNode(true).content);
  } else {
    tag.innerHTML = el.innerHTML;
  }
  return tag;
};

// ../src/PluginReactive/directives_branch/_if.ts
var _if = (ctxRoot, el, [exp]) => {
  const branches = [[el, exp]];
  let elseEl;
  let elseExp;
  while (elseEl = nextWalkable(el)) {
    elseExp = null;
    if (pullAttr(elseEl, "*else") === "" || (elseExp = pullAttr(elseEl, "*else-if"))) {
      elseEl.remove();
      branches.push([elseEl, elseExp]);
    } else {
      break;
    }
  }
  let [parent, anchor] = parentAndAnchor(el);
  if (!parent) {
    return;
  }
  const next = nextWalkable(el);
  el.remove();
  let ctx;
  let activeBranchIndex = -1;
  const removeActiveContext = () => {
    if (ctx) {
      parent.insertBefore(anchor, ctx.start);
      ctx.teardown();
      ctx = void 0;
    }
  };
  ctxRoot.effect(() => {
    for (let i = 0; i < branches.length; i++) {
      const [el2, exp2] = branches[i];
      if (!exp2 || ctxRoot.eval(exp2)) {
        if (i !== activeBranchIndex) {
          removeActiveContext();
          ctx = ctxRoot.scope(el2).mount(parent, anchor);
          anchor.remove();
          activeBranchIndex = i;
        }
        return;
      }
    }
    activeBranchIndex = -1;
    removeActiveContext();
  }, () => {
  });
  return next;
};

// ../src/PluginReactive/directives_branch/_each.ts
var forAliasRE = /([\s\S]*?)\s+(?:in|of)\s+([\s\S]*)/;
var forIteratorRE = /,([^,\}\]]*)(?:,([^,\}\]]*))?$/;
var stripParensRE = /^\(|\)$/g;
var destructureRE = /^[{[]\s*((?:[\w_$]+\s*,?\s*)+)[\]}]$/;
var _each = (ctxRoot, el, dir) => {
  const [exp] = dir;
  const inMatch = exp.match(forAliasRE);
  if (!inMatch) {
    logWarn(`[*each] expression: ${exp}`);
    return;
  }
  const sourceExp = inMatch[2].trim();
  let valueExp = inMatch[1].trim().replace(stripParensRE, "").trim();
  let destructureBindings;
  let isArrayDestructure = false;
  let indexExp = "index";
  let match;
  if (match = valueExp.match(forIteratorRE)) {
    valueExp = valueExp.replace(forIteratorRE, "").trim();
    indexExp = match[1].trim();
  }
  if (match = valueExp.match(destructureRE)) {
    destructureBindings = match[1].split(",").map((s) => s.trim());
    isArrayDestructure = valueExp[0] === "[";
  }
  let [parent, anchor] = parentAndAnchor(el, dir);
  const next = nextWalkable(el);
  el.remove();
  const createChildContexts = (source) => {
    const dataArr = [];
    let i = 0;
    if (isArray(source)) {
      for (; i < source.length; i++) {
        dataArr.push(createChildData(source[i], i));
      }
    } else if (isNumber(source)) {
      for (; i < source; i++) {
        dataArr.push(createChildData(i, i));
      }
    } else if (isObject(source)) {
      for (const k in source) {
        dataArr.push(createChildData(source[k], i++, k));
      }
    }
    const ctxs2 = dataArr.map((data) => {
      const ctx = ctxRoot.scope(el, data);
      return ctx;
    });
    return ctxs2;
  };
  const createChildData = (value, index, objKey) => {
    const data = {};
    if (destructureBindings) {
      destructureBindings.forEach(
        (b, i) => data[b] = value[isArrayDestructure ? i : b]
      );
    } else {
      data[valueExp] = value;
    }
    if (indexExp) {
      data[indexExp] = objKey ?? index;
    }
    return data;
  };
  let ctxs;
  const cleanSaved = () => {
    ctxs?.forEach((ctx) => ctx.teardown());
    ctxs = [];
  };
  ctxRoot.effect(() => {
    try {
      cleanSaved();
      parent = contextableParent(anchor);
      let source = ctxRoot.eval(sourceExp);
      ctxs = createChildContexts(source);
      ctxs.forEach((ctx) => ctx.mount(parent, anchor));
    } catch (e) {
      console.error("[*each] ", e);
    }
  });
  return next;
};

// ../src/PluginReactive/directives_branch/_promise.ts
var OP_AWAIT = "*await";
var OP_THEN = "*then";
var OP_CATCH = "*catch";
var OP_GET = "*get";
var OP_QUERY = "*query";
var OP_POST = "*post";
var OP_PUT = "*put";
var OP_PATCH = "*patch";
var OP_DELETE = "*delete";
var makeDirectiveFilter = (opArr) => new RegExp("^" + ObjectValues(opArr).map(RegExp.escape).join("|"));
var rePromise = makeDirectiveFilter([OP_AWAIT, OP_GET, OP_QUERY, OP_POST, OP_PUT, OP_PATCH, OP_DELETE]);
var blockOps = {
  [1 /* Then */]: OP_THEN,
  [2 /* Catch */]: OP_CATCH
};
var rePipe = /^\|(%%|!!)/;
var removePromiseDirectives = (el) => getDirectives(el, rePromise).forEach((def) => el.removeAttribute(def[DIR_FULL]));
var _promise = (ctxRoot, elRoot, dirRoot) => {
  const [expRoot] = dirRoot;
  const op = dirRoot[DIR_OP];
  if (!expRoot) {
    return;
  }
  let ctx;
  let ptr = elRoot;
  const method = op !== OP_AWAIT && op.slice(1);
  removePromiseDirectives(elRoot);
  const blkSpecs = {
    [0 /* Promise */]: [elRoot, expRoot]
  };
  let done = false;
  const scan = (key, forceWalk) => {
    let tpl;
    if (ptr && !done) {
      if (getDirectives(ptr, rePromise).length) {
        done = true;
      } else {
        const dir = pullDir(ptr, blockOps[key]);
        if (dir) {
          tpl = blkSpecs[key] = [ptr, dir[DIR_EXP]];
        }
        if (tpl || forceWalk) {
          ptr = nextWalkable(ptr);
        }
      }
    }
    return tpl;
  };
  const soft = (key) => scan(key, false);
  const hard = (key) => scan(key, true);
  if (soft(1 /* Then */)) {
    soft(2 /* Catch */);
  } else if (!hard(2 /* Catch */)) {
    soft(1 /* Then */);
    soft(2 /* Catch */);
  }
  const [parent, anchor] = parentAndAnchor(elRoot);
  ObjectValues(blkSpecs).forEach(([el]) => el.remove());
  if (!parent) {
    return ptr;
  }
  const isAwaitOp = op === OP_AWAIT;
  const hasResultBlock = !!(blkSpecs[1 /* Then */] || blkSpecs[2 /* Catch */]);
  if (!isAwaitOp && !hasResultBlock) {
    blkSpecs[1 /* Then */] = [elRoot, ""];
    if (!getDirectives(elRoot, rePipe).length) {
      elRoot.setAttribute("!!", "");
    }
  }
  const hasSeparatePromiseBlock = elRoot !== blkSpecs[1 /* Then */]?.[0] && elRoot !== blkSpecs[2 /* Catch */]?.[0];
  let controller;
  const show = (key, value) => {
    ctx?.teardown();
    ctx = void 0;
    if (blkSpecs[key]) {
      const [el, exp] = blkSpecs[key];
      const data = {};
      if (key !== 0 /* Promise */) {
        data[exp || STORE_DEFAULT_INDEX] = value;
      }
      try {
        ctx = ctxRoot.scope(el, data).mount(parent, anchor);
      } catch (err) {
        console.error(err);
      }
    }
  };
  ctxRoot.onTeardown(() => controller?.abort());
  ctxRoot.effect(async () => {
    controller?.abort();
    const { signal: signal2 } = controller = new AbortController();
    try {
      let promise;
      if (method) {
        const url = isSimplePath(expRoot) ? expRoot : ctxRoot.eval(expRoot);
        if (!isString(url)) {
          throw `Fetch ${method} URL is not a string`;
        }
        promise = fetch(url, { method, signal: signal2 });
      } else {
        promise = PromiseResolve(ctxRoot.eval(expRoot));
      }
      if (hasSeparatePromiseBlock && await isPromisePending(promise) && !signal2.aborted) {
        show(0 /* Promise */);
      }
      let key = 1 /* Then */;
      let value;
      try {
        value = await promise;
      } catch (err) {
        key = 2 /* Catch */;
        value = err;
      }
      if (!signal2.aborted) {
        show(key, value);
      }
    } catch (err) {
      console.error(err);
    }
  });
  return ptr;
};

// ../src/PluginReactive/directives_branch/_as.ts
var _as = (ctx, el, [exp]) => {
  const { man } = ctx;
  if (!exp) {
    logWarn(`[*as] empty expression`);
    return;
  }
  if (!isTemplateElement(el)) {
    logWarn(`[*as] not a template`);
    return;
  }
  let as;
  ctx.effect(() => {
    as?.remove();
    as = void 0;
    const value = ctx.eval(exp);
    if (!isString(value)) {
      return;
    }
    let tagName;
    if (isValidComponentName(value)) {
      tagName = value;
    } else if (isValidComponentPath(value)) {
      try {
        const { name, path } = man.resolve(value);
        tagName = name;
        if (!man.has(tagName)) {
          man.get(path);
        }
      } catch (e) {
        return;
      }
    } else {
      return;
    }
    as = makeElementAs(el, tagName);
    walk(ctx, as);
    el.before(as);
  }, () => {
    as = void 0;
  });
};

// ../src/PluginReactive/directives/_text.ts
var textHandler = (isHTML) => (ctx, elRoot, [exp, camel]) => {
  const exprReal = camel ?? exp;
  const [start, end] = [new Text(), new Text()];
  elRoot[isMetaElement(elRoot) ? "before" : "append"](start, end);
  let latestRun = 0;
  ctx.onTeardown(() => latestRun++);
  ctx.effect(async () => {
    const run2 = ++latestRun;
    const valResolved = await PromiseResolve(ctx.eval(exprReal || STORE_DEFAULT_INDEX));
    if (run2 === latestRun) {
      const val = valResolved instanceof Response ? await valResolved.text() : valResolved;
      if (run2 === latestRun) {
        const text = String(val ?? "");
        if (isHTML) {
          deleteRange(start, end, false);
          end.before(createDocumentFragment(text));
        } else {
          start.nodeValue = text;
        }
      }
    }
  });
};
var _text = textHandler(false);
var _html = textHandler(true);

// ../src/PluginReactive/directives/_event.ts
var _event = (ctx, el, [
  exp,
  camel
]) => {
  if (!camel) {
    return;
  }
  let handler;
  if (simplePathRE.test(exp)) {
    const value = ctx.eval(exp);
    if (isFunction(value)) {
      handler = value;
    }
  } else {
    handler = ctx.eval(`$event => ${exp}`);
  }
  if (handler) {
    el.addEventListener(camel, handler);
    ctx.onTeardown(() => el.removeEventListener(camel, handler));
  }
};

// ../src/PluginReactive/directives/_attribute.ts
var _attribute = (ctx, el, {
  [DIR_EXP]: exp,
  [DIR_KEBAB]: attrName
}) => {
  if (!attrName) {
    return;
  }
  if (attrName === "class") {
    return bindClass(ctx, el, exp);
  }
  if (attrName === "style") {
    return bindStyle(ctx, el, exp);
  }
  const exprReal = exp || attrName;
  ctx.effect(() => {
    try {
      const value = ctx.eval(exprReal);
      if (isBoolean(value)) {
        if (value) {
          el.setAttribute(attrName, "");
        } else {
          el.removeAttribute(attrName);
        }
      } else if (value == null) {
        el.removeAttribute(attrName);
      } else if (value) {
        el.setAttribute(attrName, `${value}`);
      }
    } catch (e) {
      console.error(`[:${attrName}] `, e);
    }
  });
};
var bindClass = (ctx, el, exp) => {
  const originalClasses = split(el.className);
  ctx.effect(() => {
    try {
      const value = ctx.eval(exp);
      const classes = new Set(originalClasses);
      if (isObject(value)) {
        ObjectEntriesEach(value, ([cls, condition]) => {
          if (condition) {
            classes.add(cls);
          }
        });
      } else if (isString(value)) {
        split(value).forEach((c) => classes.add(c));
      }
      el.className = ArrayFrom(classes).join(" ");
    } catch (e) {
      console.error("[:class] ", e);
    }
  });
};
var bindStyle = (ctx, el, exp) => {
  const originalStyle = el.getAttribute("style") || "";
  ctx.effect(() => {
    try {
      const value = ctx.eval(exp);
      el.setAttribute("style", originalStyle);
      if (isString(value)) {
        el.style.cssText = `${originalStyle}; ${value}`;
      } else if (isObject(value)) {
        ObjectEntriesEach(value, ([prop, val]) => {
          if (val != null) {
            el.style.setProperty(camelToKebab(prop), `${val}`);
          }
        });
      }
    } catch (e) {
      console.error("[:style] ", e);
    }
  });
};

// ../src/PluginReactive/directives/_data.ts
var _data = (ctx, _el, [
  exp,
  camel,
  mods
]) => {
  const [mod = STORE_MOD_VAR] = storeMods.intersection(mods);
  const store = ctx[mod];
  try {
    const v = ctx.eval(exp);
    if (camel) {
      store([camel, v]);
    } else if (isObject(v)) {
      ObjectEntriesEach(v, store);
    } else {
      throw "";
    }
  } catch (e) {
    logWarn(`[$${camel}]`, e);
  }
};
var withData = (handler) => (ctx, el, def) => {
  _data(ctx, el, def);
  handler(ctx, el, def);
};

// ../src/PluginReactive/directives/_cssprop.ts
var _cssprop = (ctx, el, [
  exp,
  camel,
  mods,
  ,
  kebab
]) => {
  if (!camel || !kebab) {
    return;
  }
  const exprReal = exp || camel;
  if (!exprReal) {
    return;
  }
  const propName = `--${kebab}`;
  let style;
  let metaScope;
  if (isMetaElement(el)) {
    style = createElement("style");
    el.before(style);
    metaScope = isShadowRoot(contextableParent(style)) ? `:host` : "@scope";
  }
  ctx.effect(() => {
    try {
      let value = ctx.eval(exprReal);
      if (mods.has("escape")) {
        value = `"${CSS.escape(value)}"`;
      }
      if (style) {
        style.textContent = `${metaScope} { ${propName}: ${value}; }`;
      } else {
        el?.style.setProperty(propName, value);
      }
    } catch (e) {
      console.error(`[${propName}] `, e);
    }
  });
};

// ../src/PluginReactive/directives/_data_cssprop.ts
var _data_cssprop = (ctx, el, def) => {
  _data(ctx, el, def);
  _cssprop(ctx, el, def.with(DIR_EXP, ""));
};

// ../src/PluginReactive/directives/_effect.ts
var reArrowFunction = /^\(\s*\)\s*=>/;
var _effect = (ctx, _el, {
  [DIR_EXP]: exp,
  [DIR_MODS]: mods
}) => {
  const MOD_ONCE = "once";
  const value = simplePathRE.test(exp) || reArrowFunction.test(exp) ? exp : `() => { ${exp} }`;
  const func = ctx.eval(value);
  if (!isFunction(func)) {
    logWarn(`(): cannot create function from '${value}'`);
    return;
  }
  if (mods.has(MOD_ONCE)) {
  } else {
    ctx.effect(func);
  }
};

// ../src/PluginReactive/registry.ts
var createRegistry = (label) => {
  const slots = /* @__PURE__ */ new Map();
  const slot = (name) => {
    let $stack = slots.get(name);
    if (!$stack) {
      slots.set(name, $stack = signal([]));
    }
    return $stack;
  };
  return {
    register(name, el) {
      const $stack = slot(name);
      if ($stack().length) {
        logWarn(`${label} receiver '${name}' is already registered.  The newest one will receive.`);
      }
      $stack([...$stack(), el]);
      return () => $stack($stack().filter((v) => v !== el));
    },
    get(name) {
      return slot(name)().at(-1);
    }
  };
};
var globalRegistry = createRegistry("Global");
var RECEIVER_GLOBAL = "##";
var registryFor = (ctx, op) => op === RECEIVER_GLOBAL ? globalRegistry : ctx.registry;

// ../src/PluginReactive/directives/_receiver.ts
var _receiver = (ctx, el, [
  exp,
  ,
  ,
  op,
  kebab,
  full
]) => {
  if (!kebab) {
    logWarn(`Receiver '${full}' requires a name`);
    return;
  }
  if (exp) {
    logWarn(`Receiver '${full}' value '${exp}' is ignored`);
  }
  if (el.id && el.id !== kebab) {
    logWarn(`Receiver '${full}' replaces id '${el.id}'`);
  }
  el.id = kebab;
  ctx.onTeardown(registryFor(ctx, op).register(kebab, el));
};
var _receiverMeta = (_ctx, _el, def) => {
  logWarn(`Receiver '${def[DIR_FULL]}' is ignored on <meta>`);
};

// ../src/PluginReactive/directives/_pipe.ts
var OP_PIPE_TEXT = "|%%";
var OP_PIPE_HTML = "|!!";
var reTarget = new RegExp(`^(?<op>##?)(?<name>${KEBAB})$`);
var _pipe = (ctx, _el, [exp, camel, mods, op, , full]) => {
  const { op: targetOp, name } = exp.match(reTarget)?.groups ?? {};
  if (!name) {
    logWarn(`Pipe '${full}' target '${exp}' must be '#name' or '##name'`);
    return;
  }
  const registry = registryFor(ctx, targetOp);
  const isHTML = op === OP_PIPE_HTML;
  const method = mods.has(TEXT_MOD_APPEND) ? "append" : mods.has(TEXT_MOD_PREPEND) ? "prepend" : "replaceChildren";
  let latest;
  let version = 0;
  const delivered = /* @__PURE__ */ new WeakMap();
  const deliver = (receiver) => {
    if (receiver && latest !== void 0 && delivered.get(receiver) !== version) {
      delivered.set(receiver, version);
      receiver[method](isHTML ? createDocumentFragment(latest) : latest);
    }
  };
  let latestRun = 0;
  ctx.onTeardown(() => latestRun++);
  ctx.effect(async () => {
    const run2 = ++latestRun;
    const valResolved = await PromiseResolve(ctx.eval(camel ?? STORE_DEFAULT_INDEX));
    if (run2 === latestRun) {
      const val = valResolved instanceof Response ? await valResolved.text() : valResolved;
      if (run2 === latestRun) {
        latest = String(val ?? "");
        version++;
        deliver(registry.get(name));
      }
    }
  });
  ctx.effect(() => deliver(registry.get(name)));
};

// ../src/PluginReactive/walk.ts
var walk = (ctx, el) => {
  let def;
  let walkPreDef, walkPostDef;
  const isContainer = !isMetaElement(el);
  if (isContainer) {
    for (const [key, handler] of branchDirs) {
      if (def = pullDir(el, key)) {
        return handler(ctx, el, def);
      }
    }
    [walkPreDef, walkPostDef] = [containerPreWalk, containerPostWalk];
  } else {
    [walkPreDef, walkPostDef] = [voidPreWalk, voidPostWalk];
  }
  const [runPre, runPost] = [walkPreDef, walkPostDef].map(
    ([reFilter, map]) => getDirectives(el, reFilter).map((def2) => map[def2[DIR_OP]] ? [def2, map[def2[DIR_OP]]] : null).filter((v) => !!v)
  );
  if (isContainer && (runPre.length || runPost.length)) {
    ctx = ctx.scope(el);
  }
  const run2 = (runDefs) => runDefs.forEach(([def2, handler]) => handler(ctx, el, def2));
  run2(runPre);
  if (isContainer) {
    walkChildren(ctx, el);
  }
  run2(runPost);
  if (!isContainer) {
    const next = nextWalkable(el);
    el.remove();
    return next;
  }
};
var walkChildren = (ctx, node = ctx.walkable) => {
  let child = node.firstElementChild;
  while (child) {
    child = walk(ctx, child) ?? nextWalkable(child);
  }
};
var makeWalkDefinition = (map) => [
  new RegExp("^" + ObjectKeys(map).map((k) => RegExp.escape(k)).join("|")),
  map
];
var branchDirs = [
  ["*if", _if],
  ["*each", _each],
  ["*as", _as],
  [OP_AWAIT, _promise],
  [OP_GET, _promise],
  [OP_QUERY, _promise],
  [OP_POST, _promise],
  [OP_PUT, _promise],
  [OP_PATCH, _promise],
  [OP_DELETE, _promise]
];
var _data_text = withData(_text);
var _data_html = withData(_html);
var containerPreWalk = makeWalkDefinition({
  "#": _receiver,
  "##": _receiver,
  $: _data,
  "$--": _data_cssprop,
  "$%%": _data_text,
  "$!!": _data_html
});
var containerPostWalk = makeWalkDefinition({
  "()": _effect,
  "?": _attribute,
  "@": _event,
  "--": _cssprop,
  "%%": _text,
  "!!": _html,
  [OP_PIPE_TEXT]: _pipe,
  [OP_PIPE_HTML]: _pipe
});
var voidPreWalk = makeWalkDefinition({
  "#": _receiverMeta,
  "##": _receiverMeta,
  $: _data,
  "$--": _data_cssprop,
  "$%%": _data_text,
  "$!!": _data_html
});
var voidPostWalk = makeWalkDefinition({
  "()": _effect,
  "--": _cssprop,
  "%%": _text,
  "!!": _html,
  [OP_PIPE_TEXT]: _pipe,
  [OP_PIPE_HTML]: _pipe
});

// ../src/PluginReactive/context.ts
var STORE_ITEM_TYPE_SYMBOL = "symbol";
var STORE_ITEM_TYPE_FUNCTION = "function";
var STORE_ITEM_TYPE_SIGNAL = "signal";
var STORE_ITEM_TYPE_COMPUTED = "computed";
var syncMap = {};
var createContext = (man, host, ptr, dataRaw = {}) => makeContext(man, host, createRegistry("Local"), ptr, dataRaw);
var makeContext = (man, host, registry, ptr, dataRaw = {}, dataParent = {}, teardownCallback = () => {
}) => {
  const frag = isTemplateElement(ptr) ? { start: new Text(), end: new Text() } : null;
  const walkable = frag ? cloneTemplateContent(ptr) : isShadowRoot(ptr) ? ptr : ptr.cloneNode(true);
  let mounted = false;
  const children = /* @__PURE__ */ new Set();
  const storeName = `${SYS_CODE}-${safeNodeName(host)}`;
  const data = {};
  const proxy = createFallbackProxy(data, dataParent);
  const teardowns = [];
  const ctx = {
    man,
    ptr,
    registry,
    get start() {
      return frag?.start ?? walkable;
    },
    get walkable() {
      return walkable;
    },
    get data() {
      return proxy;
    },
    scope(ptr2, dataNew = {}) {
      const scoped = makeContext(
        man,
        host,
        registry,
        ptr2,
        dataNew,
        proxy,
        () => children.delete(scoped)
      );
      children.add(scoped);
      return scoped;
    },
    mount(parent, anchor) {
      if (frag) {
        const { start, end } = frag;
        if (mounted) {
          let node = start;
          let next;
          while (node) {
            next = node.nextSibling;
            parent.insertBefore(node, anchor);
            if (node === end) {
              break;
            }
            node = next;
          }
        } else {
          walkChildren(ctx);
          parent.insertBefore(end, anchor);
          parent.insertBefore(start, end);
          parent.insertBefore(walkable, end);
        }
      } else {
        if (!mounted) {
          walk(ctx, walkable);
        }
        parent.insertBefore(walkable, anchor);
      }
      mounted = true;
      return ctx;
    },
    teardown() {
      ArrayFrom(children).forEach((child) => child.teardown());
      teardowns.forEach((fn) => fn());
      teardownCallback();
      if (!mounted) {
        return;
      }
      if (frag) {
        deleteRange(frag.start, frag.end, true);
      } else {
        ;
        walkable.remove?.();
      }
    },
    effect(fn, cleanup) {
      setTimeout(() => {
        const fnFix = isAsyncFunction(fn) ? () => {
          fn();
        } : fn;
        ctx.onTeardown(effect(fnFix));
        if (cleanup) {
          ctx.onTeardown(cleanup);
        }
      });
    },
    onTeardown(fn) {
      teardowns.push(fn);
    },
    eval(exp, data2) {
      return isSymbol(exp) ? ctx.data[exp] : evaluate(exp, ctx.data, data2 ?? {});
    },
    [STORE_MOD_VAR](entry) {
      addItem(createSimpleItem(entry));
    },
    [STORE_MOD_CALC](entry) {
      addItem(createComputedItem(entry));
    },
    [STORE_MOD_SYNC]([camel, value]) {
      if (isSymbol(camel)) {
        return;
      }
      const keyId = `${storeName}-${camel}`;
      syncMap[keyId] ??= createSimpleItem([camel, value]);
      addItem(syncMap[keyId]);
    },
    [STORE_MOD_SAVE]([camel, value]) {
      if (isSymbol(camel)) {
        return;
      }
      const persistItem = () => {
        if (isFunction(value)) {
          return [camel, value, STORE_ITEM_TYPE_FUNCTION];
        }
        const json = localStorage.getItem(keyId);
        const signal2 = signal(json ? JSON.parse(json) : value);
        effect(() => {
          localStorage.setItem(keyId, JSON.stringify(signal2()));
        });
        return [camel, signal2, STORE_ITEM_TYPE_SIGNAL];
      };
      const keyId = `${storeName}-${camel}`;
      syncMap[keyId] ??= persistItem();
      addItem(syncMap[keyId]);
    }
  };
  const addItem = ([camel, val, type]) => {
    switch (type) {
      case STORE_ITEM_TYPE_SYMBOL:
      case STORE_ITEM_TYPE_FUNCTION:
        data[camel] = val;
        break;
      case STORE_ITEM_TYPE_SIGNAL:
      case STORE_ITEM_TYPE_COMPUTED:
        ObjectDefineProperty(data, camel, {
          get() {
            return val();
          },
          set(valNew) {
            val(valNew);
          },
          enumerable: true
        });
    }
  };
  const createSymbolItem = (entry) => [...entry, STORE_ITEM_TYPE_SYMBOL];
  const createFunctionItem = ([key, val]) => [key, val.bind(host), STORE_ITEM_TYPE_FUNCTION];
  const createSignalItem = ([key, val]) => [key, signal(val), STORE_ITEM_TYPE_SIGNAL];
  const createComputedItem = ([key, val]) => [key, computed(val), STORE_ITEM_TYPE_SIGNAL];
  const createSimpleItem = (entry) => {
    const [, val] = entry;
    return isSymbol(val) ? createSymbolItem(entry) : isFunction(val) ? createFunctionItem(entry) : createSignalItem(entry);
  };
  Reflect.ownKeys(dataRaw).forEach(((key) => addItem(createSimpleItem([key, dataRaw[key]]))));
  return ctx;
};
var createFallbackProxy = (data, parent) => new Proxy(data, {
  has(_target, camel) {
    return camel in data || camel in parent;
  },
  ownKeys(_target) {
    return uniqueArr(ObjectKeys(data), ObjectKeys(parent));
  },
  get(_target, camel) {
    if (camel === Symbol.unscopables) {
      return;
    }
    return data[camel] ?? parent[camel];
  },
  set(_target, camel, val) {
    if (camel in data) {
      return Reflect.set(data, camel, val);
    }
    if (camel in parent) {
      return Reflect.set(parent, camel, val);
    }
    logWarn(`Property '${String(camel)}' undefined`);
    return false;
  }
});

// ../src/PluginReactive/PluginReactive.ts
var FunctionsIndex = /* @__PURE__ */ Symbol();
var PropsIndex = /* @__PURE__ */ Symbol();
var ContextIndex = /* @__PURE__ */ Symbol();
var DataIndex = "$data";
var PluginReactive_default = {
  async define({ Com, Raw, params }) {
    const Upgrade = Com;
    const proto = Upgrade.prototype;
    const rawProto = Raw.prototype;
    const funcs = {};
    Object.getOwnPropertyNames(rawProto).filter(isUserKey).forEach((k) => {
      const v = rawProto[k];
      if (isFunction(v)) {
        funcs[k] = v;
      }
    });
    const propDefs = parseParams(funcs, params);
    ObjectAssign(Upgrade, {
      [FunctionsIndex]: funcs,
      [PropsIndex]: propDefs
    });
    Com[STATIC_OBSERVED_ATTRIBUTES] = uniqueArr(
      Com[STATIC_OBSERVED_ATTRIBUTES],
      ObjectKeys(propDefs)
    );
    ObjectEntriesEach(propDefs, ([_kebab, [camel, pipe]]) => {
      ObjectDefineProperty(proto, camel, {
        get() {
          return this[DataIndex][camel];
        },
        set(newValue) {
          this[DataIndex][camel] = pipe(newValue);
        }
        // set(newValue) {
        //   if (propDefs[k].reflect) {
        //     this.setAttribute(k, newValue)
        //   } else {
        //     this[DataIndex][k] = pipe(newValue)
        //   }
        // },
      });
    });
    ObjectAssign(proto, {
      $computed: computed,
      $signal: signal,
      $trigger: trigger
    });
  },
  [ATTRIBUTE_CHANGED]({ Com, el }) {
    const { [PropsIndex]: propDefs } = Com;
    return (kebab, _oldValue, newValue) => {
      const data = el[DataIndex];
      const [camel, pipe] = propDefs[kebab];
      if (data && camel) {
        data[camel] = pipe(newValue);
      }
    };
  },
  [CONNECTED]({ Com, man, el, root }) {
    return () => {
      const ctx = createContext(man, el, root, makeContextData(Com, el));
      ObjectAssign(el, {
        [ContextIndex]: ctx,
        get [DataIndex]() {
          return ctx.data;
        },
        $effect(fn) {
          ctx.effect(fn);
        }
      });
      walkChildren(ctx);
    };
  },
  [DISCONNECTED]({ el }) {
    return () => el[ContextIndex]?.teardown();
  }
};
var parseParams = (funcs, params) => {
  const propDefs = {};
  for (const dir of ArrayFrom(params)) {
    const [exp, camel, mods, op, kebab] = dir;
    if (op === "$" && kebab && camel) {
      params.delete(dir);
      const eVal = exp ? evaluate(exp, {}, funcs) : void 0;
      let pipe;
      if (mods.has("int")) {
        pipe = (v) => Math.round(Number(v ?? eVal) || 0);
      } else if (mods.has("bool")) {
        if (exp) {
          logWarn(`bool parameter '${camel}' cannot have default value`);
        }
        pipe = (v) => v != null;
      } else {
        pipe = isFunction(eVal) ? eVal : (v) => v ?? eVal;
      }
      propDefs[kebab] = [camel, pipe];
    }
  }
  return propDefs;
};
var makeContextData = ({
  [FunctionsIndex]: funcs,
  [PropsIndex]: propDefs
}, el) => {
  const data = { ...funcs };
  ObjectEntriesEach(propDefs, ([kebab, [camel, pipe]]) => {
    data[camel] = pipe(el.getAttribute(kebab));
  });
  return data;
};

// ../src/starcom.ts
var starcom = component_manager_default([
  PluginCore_default,
  PluginDOM_default,
  PluginRelative_default,
  PluginImport_default,
  PluginStyle_default,
  PluginReactive_default
]);
starcom.start();

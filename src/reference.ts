
export interface ComponentIdentity {
  readonly path: string,
  readonly name: string,
}
export type ComponentDef = {
  readonly path: string,
  readonly name: string,
  readonly tpl: HTMLTemplateElement,
}

type PluginStart = (man: ComponentManager) => Promise<void>
type PluginParse = (params: PluginParseParams) => Promise<void>
type PluginDefine = (params: PluginDefineParams) => Promise<void>
type PluginConstruct = (params: PluginConstructParams) => void

export type PluginCallbackParams = {
  Com: WebComponentConstructor,
  Raw: RawComponentConstructor,
  el: WebComponent,
  root: ShadowRoot,
  // A copy of the template content.  It becomes empty when it's added to root because its elements are transferred.
  content: DocumentFragment,
  man: ComponentManager,
}

type CustomElementCallbackReturn = void | Promise<void>
export type AttributeChangedCallback = (name: string, oldValue: string | null, newValue: string | null) => CustomElementCallbackReturn
export type ConnectedCallback = () => CustomElementCallbackReturn
export type DisconnectedCallback = () => CustomElementCallbackReturn
export type FormAssociatedCallback = (form: HTMLFormElement | null) => CustomElementCallbackReturn
export type FormDisabledCallback = (isDisabled: boolean) => CustomElementCallbackReturn
export type FormResetCallback = () => CustomElementCallbackReturn
export type FormStateRestoreCallback = (state: string | File | FormData, reason: 'autocomplete' | 'restore') => CustomElementCallbackReturn

// What each lifecycle callback receives from the browser.
export type PluginCallbackArgs = {
  attributeChangedCallback: Parameters<AttributeChangedCallback>
  connectedCallback: Parameters<ConnectedCallback>
  disconnectedCallback: Parameters<DisconnectedCallback>
  // formAssociatedCallback: Parameters<FormAssociatedCallback>
  // formDisabledCallback: Parameters<FormDisabledCallback>
  // formResetCallback: Parameters<FormResetCallback>
  // formStateRestoreCallback: Parameters<FormStateRestoreCallback>
}
export type PluginCallbackKey = keyof PluginCallbackArgs

export type PluginCallbacks = {
  [K in PluginCallbackKey]: (params: PluginCallbackParams, ...args: PluginCallbackArgs[K]) => CustomElementCallbackReturn
}

export interface Plugin extends Partial<PluginCallbacks> {
  start?: PluginStart
  parse?: PluginParse
  define?: PluginDefine
  construct?: PluginConstruct
}

export interface PluginManager extends PluginCallbacks {
  start: PluginStart
  parse: PluginParse
  define: PluginDefine
  construct: PluginConstruct
}

export interface ComponentManager {
  start: () => Promise<void>,
  define: ComponentDefiner,
  get: ComponentImporter,
  resolve: ComponentResolver,
  has: (name: string) => boolean
  defer: (ident: ComponentIdentity) => void
  load: (name: string) => Promise<ComponentDef | undefined> | undefined
}
// Where relative paths start from: a URL, or the file of a component.  The component can be given as its element
// or its definition.
export type ComponentBase = string | WebComponent | ComponentDef
export type ComponentDefiner = (name: string | null, tpl: HTMLTemplateElement, base?: ComponentBase) => Promise<ComponentDef | undefined>
export type ComponentImporter = (url: string, tpl?: HTMLTemplateElement, base?: ComponentBase) => Promise<ComponentDef | undefined> 
export type ComponentResolver = (url: string, base?: ComponentBase) => ComponentIdentity

export type PluginParseParams = {
  man: ComponentManager,
  def: ComponentDef
  frag: DocumentFragment,
}
export type PluginDefineParams = {
  man: ComponentManager,
  Com: WebComponentConstructor,
  Raw: RawComponentConstructor,
  frag: DocumentFragment,
  exports: ModuleExports,
  params: ComponentParams
}
export type PluginConstructParams = {
  man: ComponentManager,
  Com: WebComponentConstructor
  Raw: RawComponentConstructor,
  el: WebComponent,
  root: ShadowRoot,
}

export type ModuleExports = Record<string, any>
export type ComponentParams = Set<DirectiveDef>

// The modifiers of a directive and their values.  A modifier without a value is `undefined`, so test for one with `in`.
export type DirectiveMods = {[mod: string]: string | undefined}

// Ordered by how often each field is read, so that destructuring needs few holes.
export type DirectiveDef = [
  exp: string,
  camel: string | undefined,
  mods: DirectiveMods,
  op: string,
  kebab: string | undefined,
  full: string,
]

// Indexes into a DirectiveDef tuple.  esbuild inlines these, so they cost nothing in the bundle.
export const DIR_EXP = 0
export const DIR_CAMEL = 1
export const DIR_MODS = 2
export const DIR_OP = 3
export const DIR_KEBAB = 4
export const DIR_FULL = 5

export interface RawComponent extends HTMLElement {
  attributeChangedCallback?(...args: Parameters<AttributeChangedCallback>): CustomElementCallbackReturn
  connectedCallback?(): CustomElementCallbackReturn
  connectedMoveCallback?(): CustomElementCallbackReturn
  disconnectedCallback?(): CustomElementCallbackReturn
  formAssociatedCallback?(...args: Parameters<FormAssociatedCallback>): CustomElementCallbackReturn
  formDisabledCallback?(...args: Parameters<FormDisabledCallback>): CustomElementCallbackReturn
  formResetCallback?(): CustomElementCallbackReturn
  formStateRestoreCallback?(...args: Parameters<FormStateRestoreCallback>): CustomElementCallbackReturn
}

export interface RawComponentConstructor {
  new (...args: any[]): RawComponent
  formAssociated?: boolean
  observedAttributes?: string[]
}

// Plugins which add to either WebComponent or its constructor should create an Upgrade interface for it.
export interface WebComponent extends RawComponent {
  constructor: WebComponentConstructor
}
export interface WebComponentConstructor extends RawComponentConstructor {
  new (...args: any[]): WebComponent
  def: ComponentDef
  observedAttributes: string[]
}

export type QueryableRoot = Document | DocumentFragment | Element 

//////////////////////////
// CONSTANTS
//////////////////////////

export const SYS_CODE = '*com'
export const FILE_POSTFIX = '.html'

export const CONSTRUCTOR = 'constructor'
export const ATTRIBUTE_CHANGED = 'attributeChangedCallback'
export const CONNECTED = 'connectedCallback'
export const CONNECTED_MOVE = 'connectedMoveCallback'
export const DISCONNECTED = 'disconnectedCallback'
export const FORM_ASSOCIATED = 'formAssociatedCallback'
export const FORM_DISABLED = 'formDisabledCallback'
export const FORM_RESET = 'formResetCallback'
export const FORM_STATE_RESTORE = 'formStateRestoreCallback'

// export const CUSTOM_CALLBACKS = [
//   ATTRIBUTE_CHANGED,
//   CONNECTED,
//   DISCONNECTED,
//   FORM_ASSOCIATED,
//   FORM_DISABLED,
//   FORM_RESET,
//   FORM_STATE_RESTORE,
// ]
// export const CUSTOM_CALLBACKS_SET = new Set(CUSTOM_CALLBACKS)

export const STATIC_FORM_ASSOCIATED = 'formAssociated'
export const STATIC_OBSERVED_ATTRIBUTES = 'observedAttributes'

import type { DATA, INTERNALS, ROOT } from './helpers.ts'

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

// The steps of a plugin for the lifecycle callbacks of a component, with what each one receives from the browser.
export type PluginCallbackArgs = {
  onAttributeChanged: Parameters<AttributeChangedCallback>
  onConnected: Parameters<ConnectedCallback>
  onDisconnected: Parameters<DisconnectedCallback>
  // onFormAssociated: Parameters<FormAssociatedCallback>
  // onFormDisabled: Parameters<FormDisabledCallback>
  // onFormReset: Parameters<FormResetCallback>
  // onFormStateRestore: Parameters<FormStateRestoreCallback>
}
export type PluginCallbackKey = keyof PluginCallbackArgs

export type PluginCallbacks = {
  [K in PluginCallbackKey]: (params: PluginCallbackParams, ...args: PluginCallbackArgs[K]) => CustomElementCallbackReturn
}

export interface Plugin extends Partial<PluginCallbacks> {
  onStart?: PluginStart
  onParse?: PluginParse
  onDefine?: PluginDefine
  onConstruct?: PluginConstruct
}

export interface PluginManager extends PluginCallbacks {
  onStart: PluginStart
  onParse: PluginParse
  onDefine: PluginDefine
  onConstruct: PluginConstruct
}

export interface ComponentManager {
  define: ComponentDefiner,
  get: ComponentImporter,
  resolve: ComponentResolver,
  has: (name: string) => boolean
  defer: (ident: ComponentIdentity) => void
  loadLazy: (name: string) => void
}
// Where relative paths start from: a URL, or the file of a component.  The component can be given as its element
// or its definition.
export type ComponentBase = string | WebComponent | ComponentDef
export type ComponentDefiner = (tpl: HTMLTemplateElement, ref?: string | null, base?: ComponentBase) => Promise<ComponentDef>
export type ComponentImporter = (ref: string, base?: ComponentBase) => Promise<ComponentDef | undefined> 
export type ComponentResolver = (ref: string, base?: ComponentBase) => ComponentIdentity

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
  params: ComponentParams
}
export type PluginConstructParams = {
  man: ComponentManager,
  Com: WebComponentConstructor
  el: WebComponent,
  root: ShadowRoot,
}

export type ModuleExports = Record<string, any>
export type ComponentParams = Set<DirectiveDef>

// The kinds of modifiers.  Each one is a list of its values, which is empty without any.  A directive lists the ones which
// it can have, always with a `?`.  One which is not set is `undefined`, so use `!!` to pass it as a boolean.

// Has no value, such as `.once`.
export type ModFlag = []
// Can have one value, such as `.debounce(300)`.
export type ModValue = [value?: string]
// Can have several values, such as `.key(enter,space)`.
export type ModList = string[]
// Any modifiers, which is all that is known before a directive takes them.  None of them has to be set.
export type AnyMods = {
  [name in string]?: ModFlag | ModValue | ModList
}

// Ordered by which fields are read together, so that destructuring needs few holes.
type DirectiveFields<Name, Mods extends AnyMods> = [
  exp: string,
  mods: Mods,
  full: string,
  camel: Name,
  kebab: Name,
  op: string,
]
// `camel` and `kebab` are the same name, so a directive has both or neither.  A check of one is enough for both.
export type DirectiveDef<Mods extends AnyMods = AnyMods> = DirectiveFields<string, Mods> | DirectiveFields<undefined, Mods>

// Indexes into a DirectiveDef tuple.  esbuild inlines these, so they cost nothing in the bundle.
export const DIR_EXP = 0
export const DIR_MODS = 1
export const DIR_FULL = 2
export const DIR_CAMEL = 3
export const DIR_KEBAB = 4
export const DIR_OP = 5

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

// Variables by their name, or by a symbol for what has no name.
export type DataRecord = Record<string | symbol, any>

// Plugins which add to either WebComponent or its constructor should create an Upgrade interface for it.
export interface WebComponent extends RawComponent {
  // The variables at the top of the component.
  readonly [DATA]: DataRecord
  readonly [ROOT]: ShadowRoot
  readonly [INTERNALS]?: ElementInternals
  // The same for scripts, which a variable called `data` replaces.
  $data: DataRecord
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

export const COM_ATTR = '*com'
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


export const STATIC_FORM_ASSOCIATED = 'formAssociated'
export const STATIC_OBSERVED_ATTRIBUTES = 'observedAttributes'

// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The U1's tools in Fluidd and in Mainsail alike. The U1 has four tools and no filament changer
// units, so the AFC panel both UIs carry, drawn for units and hubs, is hidden and this tile shows
// what is on each tool instead: its spool colours, its filament, Load or Unload, Eject for the tool
// in use and, with the Spoolman helper installed, the Spoolman buttons of the lane that feeds it.
//
// The hidden AFC panel is still drawn, out of sight, because it owns what this tile reuses rather
// than copies: the AFC menu and settings, each lane's spool picker and filament dialog, and the
// Spoolman helper's changes to them. Everything is one file because the switchboard loads every
// file in its module folder as a ui-plugin of its own.

const ICON_PATHS = Object.freeze({
  addSpool: 'M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z',
  updateSpoolData: 'M9,16V10H5L12,3L19,10H15V16H9M5,20V18H19V20H5Z',
  linkSpool: 'M10.59,13.41C11,13.8 11,14.44 10.59,14.83C10.2,15.22 9.56,15.22 9.17,14.83C7.22,12.88 7.22,9.71 9.17,7.76V7.76L12.71,4.22C14.66,2.27 17.83,2.27 19.78,4.22C21.73,6.17 21.73,9.34 19.78,11.29L18.29,12.78C18.3,11.96 18.17,11.14 17.89,10.36L18.36,9.88C19.54,8.71 19.54,6.81 18.36,5.64C17.19,4.46 15.29,4.46 14.12,5.64L10.59,9.17C9.41,10.34 9.41,12.24 10.59,13.41M13.41,9.17C13.8,8.78 14.44,8.78 14.83,9.17C16.78,11.12 16.78,14.29 14.83,16.24V16.24L11.29,19.78C9.34,21.73 6.17,21.73 4.22,19.78C2.27,17.83 2.27,14.66 4.22,12.71L5.71,11.22C5.7,12.04 5.83,12.86 6.11,13.65L5.64,14.12C4.46,15.29 4.46,17.19 5.64,18.36C6.81,19.54 8.71,19.54 9.88,18.36L13.41,14.83C14.59,13.66 14.59,11.76 13.41,10.59C13,10.2 13,9.56 13.41,9.17Z',
  collapse: 'M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z'
})

const LANE_ACTIONS = Object.freeze([
  Object.freeze({ command: 'SH_ADD_SPOOL_FROM_TAG', label: 'Add spool', iconPath: ICON_PATHS.addSpool, addsSpool: true, offWhenSpoolIsKnown: 'This lane is already on a Spoolman spool' }),
  Object.freeze({ command: 'SH_APPLY_TAG_TO_SPOOL', label: 'Update spool data', iconPath: ICON_PATHS.updateSpoolData, addsSpool: false, offWhenSpoolIsKnown: null }),
  Object.freeze({ command: 'SH_BIND_CARD_UID', label: 'Link spool', iconPath: ICON_PATHS.linkSpool, addsSpool: false, offWhenSpoolIsKnown: null })
])

// Each UI keeps the browser's copy of the Spoolman spool list in a store module of its own.
const SPOOL_STORES = Object.freeze([
  Object.freeze({ ui: 'fluidd', holdsSpools: state => Boolean(state.spoolman), spools: state => state.spoolman.spools, refresh: 'spoolman/init' }),
  Object.freeze({ ui: 'mainsail', holdsSpools: state => Boolean(state.server?.spoolman), spools: state => state.server.spoolman.spools, refresh: 'server/spoolman/refreshSpools' })
])

// Spoolman keeps a colour as six hex digits, or eight with transparency; a tag gives six.
const HEX_COLOUR = /^#?([0-9a-f]{6}|[0-9a-f]{8})$/i
const LANE_OBJECT_PREFIX = 'AFC_lane '
// What a lane reports when its tag knows nothing: no material and Klipper's white default colour,
// which is not a colour anybody read off a spool.
const NOTHING_THE_TAG_KNOWS = 'NONE'
const UNREAD_LANE_COLOUR = '#ffffff'
const NO_ANSWER = 'No answer from the printer.'
const NOT_WHILE_PRINTING = 'Not while printing'
const ONLY_THE_TOOL_IN_USE = 'Only the tool in use can be ejected'
const NO_AFC_PANEL = 'The AFC panel is not on the dashboard'
const NO_LANE_IN_AFC_PANEL = 'The AFC panel is not showing this lane'
const NO_FILAMENT_IN_LANE = 'No filament in this lane'

const HEADER_ACTIONS = Object.freeze([
  Object.freeze({ command: 'SH_CLEAR_ALL_SPOOLS', label: 'Clear all spools', askFirst: 'Clear the spool on every lane?' }),
  Object.freeze({ command: 'SH_DETECT_SPOOLS', label: 'Detect spools', askFirst: null }),
  Object.freeze({ command: 'SH_CLEAR_ACTIVE_SPOOL', label: 'Clear active', askFirst: null })
])

// Fluidd's AFC card names its header slot menu, Mainsail's AFC panel names it buttons.
const AFC_MENU_SLOTS = Object.freeze(['menu', 'buttons'])

// The add is a gcode command and answers nothing. The lane carrying a new spool id is the answer,
// and a lane that never carries one was never added to, so the wait is given up after this long
// rather than left to greet a spool someone puts on that lane much later.
const ADD_ANSWER_WAIT_MS = 30000
// The refreshed spool list is a question to Spoolman, answered in a moment or not at all.
const SPOOL_LIST_WAIT_MS = 5000
const SPOOL_ADDED = 'Spool added'
const SPOOL_ADDED_WITH_NO_WEIGHT = 'Spool added. Its filament has no weight in Spoolman, so what is left on the spool cannot be tracked. Open that filament in Spoolman and give it a weight.'

export default {
  id: 'u1-tools',
  title: 'U1 Tools',
  capabilities: [],
  uis: ['fluidd', 'mainsail'],
  minSwitchboardVersion: '0.1.0-pre.6',
  onMount (api) {
    const afcLink = api.vue.observable({ tile: null, menuParts: Object.freeze([]) })
    api.patchTile('afc', ownTile => hiddenAfcTile(componentConstructor(api.vue, ownTile), afcLink))
    api.addTile({ name: 'tools', title: 'Tools', component: toolsPanel(api, afcLink) })
  }
}

function componentConstructor (vue, component) {
  return typeof component === 'function' ? component : vue.extend(component)
}

// The AFC tile, drawn as itself inside a box that is never shown. Its dialogs still open, because
// Vuetify moves an open dialog out to the page's root.
function hiddenAfcTile (ownTile, afcLink) {
  return ownTile.extend({
    render: renderHiddenAfcTile,
    mounted: linkAfcTile,
    beforeDestroy: unlinkAfcTile,
    u1Tools: { ownTile, afcLink }
  })
}

// The menu parts are only known once the tile has drawn its header slot, so the render itself
// hands them to the tools tile, and only when they change, so neither tile draws again for nothing.
function renderHiddenAfcTile (createElement) {
  const { ownTile, afcLink } = this.$options.u1Tools
  const tile = ownTile.options.render.call(this, createElement)
  const menuParts = afcMenuParts(tile)
  if (!sameParts(menuParts, afcLink.menuParts)) afcLink.menuParts = Object.freeze(menuParts)
  return createElement('div', { style: { display: 'none' } }, [tile])
}

// The header slot holds the AFC menu and the AFC settings, each a component with no props, so the
// tools tile can draw its own copy of each from its constructor alone.
export function afcMenuParts (tileVnode) {
  const slots = tileVnode?.data?.scopedSlots ?? {}
  const slotName = AFC_MENU_SLOTS.find(name => typeof slots[name] === 'function')
  if (!slotName) return []
  return [slots[slotName]()].flat().map(vnode => vnode?.componentOptions?.Ctor).filter(Boolean)
}

function sameParts (menuParts, sharedParts) {
  return menuParts.length === sharedParts.length && menuParts.every((part, position) => part === sharedParts[position])
}

function linkAfcTile () {
  this.$options.u1Tools.afcLink.tile = this
}

function unlinkAfcTile () {
  const afcLink = this.$options.u1Tools.afcLink
  if (afcLink.tile === this) afcLink.tile = null
}

// Vue hands a component's own options to its instances, so the panel finds the api there.
function toolsPanel (api, afcLink) {
  return {
    name: 'u1-tools-panel',
    data: () => ({ barMemory: {}, choice: null }),
    render: renderToolsPanel,
    u1Tools: { api, afcLink }
  }
}

function panelApi (panel) {
  return panel.$options.u1Tools.api
}

function panelAfcLink (panel) {
  return panel.$options.u1Tools.afcLink
}

function renderToolsPanel (createElement) {
  const lanes = afcLanes(panelApi(this).printer)
  if (lanes.length === 0) return createElement('div', { class: 'pa-4' }, 'The printer reports no tools.')
  return createElement('div', { class: 'py-2' }, [toolsHeader(createElement, this), ...lanes.map(lane => toolRow(createElement, this, lane))])
}

function toolsHeader (createElement, panel) {
  const api = panelApi(panel)
  const spoolmanButtons = headerActions(api.printer).map(action => headerActionButton(createElement, panel, action))
  const menuParts = panelAfcLink(panel).menuParts.map(menuPart => createElement(menuPart))
  return createElement('div', { class: 'd-flex justify-end align-center flex-wrap px-4' }, [...spoolmanButtons, ...menuParts])
}

function headerActionButton (createElement, panel, action) {
  return textButton(createElement, panel, action.label, null, () => runHeaderAction(panelApi(panel), action))
}

function runHeaderAction (api, action) {
  if (action.askFirst && !window.confirm(action.askFirst)) return
  sendGcode(api, action.command)
}

export function afcLanes (printer) {
  const laneNames = printer?.AFC?.lanes ?? []
  return laneNames.map(laneName => printer[LANE_OBJECT_PREFIX + laneName]).filter(Boolean)
}

function laneByName (printer, laneName) {
  return printer?.[LANE_OBJECT_PREFIX + laneName]
}

function toolRow (createElement, panel, lane) {
  const spool = knownSpool(panel, lane.spool_id)
  return createElement('div', { class: 'px-4 py-1', attrs: { title: toolTooltip(lane, spool) } }, [
    createElement('div', { class: 'd-flex align-center' }, [
      spoolButton(createElement, panel, lane, spoolColours(lane, spool)),
      toolText(createElement, lane, spool),
      toolChangeButton(createElement, panel, lane),
      ejectButton(createElement, panel, lane)
    ]),
    spoolmanBar(createElement, panel, lane, spool),
    spoolChooser(createElement, panel, lane)
  ])
}

// On the U1 a lane feeds the tool of the same number, which the lane publishes as `lane`.
export function toolLabel (lane) {
  return Number.isInteger(lane.lane) ? `T${lane.lane} (${lane.name})` : lane.name
}

// The lane's own name is what the tag or the printer wrote; Spoolman's names a spool the lane only
// points at, so it fills in when the lane has none.
export function filamentLine (lane, spool) {
  const filamentName = lane.filament_name || spool?.filament?.name
  const material = laneMaterial(lane) || spool?.filament?.material
  return [filamentName, material].filter(Boolean).join(', ') || 'No spool'
}

// The Spoolman helper writes the brand into the lane's filament name, so the vendor is added only
// when the name does not already start with it.
export function toolTooltip (lane, spool) {
  const filamentName = lane.filament_name || spool?.filament?.name || ''
  const vendor = spool?.filament?.vendor?.name
  if (!vendor || filamentName.startsWith(vendor)) return filamentName
  return `${vendor} ${filamentName}`.trim()
}

function laneMaterial (lane) {
  return lane.material === NOTHING_THE_TAG_KNOWS ? '' : lane.material
}

function toolText (createElement, lane, spool) {
  return createElement('div', { class: 'flex-grow-1', style: { minWidth: 0 } }, [
    createElement('div', { class: 'font-weight-bold' }, toolLabel(lane)),
    createElement('div', { class: 'text-caption text-truncate' }, filamentLine(lane, spool))
  ])
}

function hexColours (colours) {
  return colours.filter(colour => HEX_COLOUR.test(String(colour))).map(colour => `#${String(colour).replace('#', '').toLowerCase()}`)
}

// A multi colour spool carries several colours, in Spoolman and on the lane that read its tag, and
// maybe none in the single colour. Whichever record names more colours is drawn, so one source
// never flattens a multi colour spool; a tie keeps Spoolman's.
export function spoolColours (lane, spool) {
  const coloursOnLane = laneColours(lane)
  const coloursInSpoolman = spoolmanColours(spool)
  return coloursOnLane.length > coloursInSpoolman.length ? coloursOnLane : coloursInSpoolman
}

function laneColours (lane) {
  const colours = hexColours(lane.colors?.length ? lane.colors : [lane.color])
  const tagIsUnread = lane.material === NOTHING_THE_TAG_KNOWS && colours.every(colour => colour === UNREAD_LANE_COLOUR)
  return tagIsUnread ? [] : colours
}

// Both UIs keep Spoolman's own spool record: one colour in color_hex, or several in
// multi_color_hexes as one comma separated text. Only Fluidd's getters add a colors list, so the
// record itself is read.
function spoolmanColours (spool) {
  const filament = spool?.filament ?? {}
  if (filament.multi_color_hexes) return hexColours(filament.multi_color_hexes.split(','))
  return hexColours(filament.color_hex ? [filament.color_hex] : [])
}

// Two positions per colour give hard stripes instead of a blend between colours.
export function stripeBackground (colours) {
  if (colours.length === 1) return colours[0]
  const stripeWidth = 100 / colours.length
  const stops = colours.map((colour, position) => `${colour} ${position * stripeWidth}% ${(position + 1) * stripeWidth}%`)
  return `linear-gradient(90deg, ${stops.join(', ')})`
}

function spoolSwatch (createElement, colours) {
  const shape = { display: 'inline-block', flex: '0 0 auto', width: '24px', height: '24px', borderRadius: '50%', border: '1px solid rgba(128, 128, 128, 0.6)' }
  const paint = colours.length ? { background: stripeBackground(colours) } : {}
  return createElement('span', { style: { ...shape, ...paint } })
}

// The swatch opens what the AFC panel opens on a click of its spool: the Spoolman spool picker,
// or the lane's filament dialog on a printer without Spoolman.
function spoolButton (createElement, panel, lane, colours) {
  return panelButton(createElement, panel, {
    look: 'swatch',
    label: 'Change spool',
    offReason: spoolOffReason(panelAfcLink(panel).tile, lane),
    content: spoolSwatch(createElement, colours),
    onClick: () => openLaneSpool(panel, lane)
  })
}

// The AFC panel draws a lane's spool, and so its spool click, only while the lane is ready.
export function spoolOffReason (afcTile, lane) {
  if (!afcTile) return NO_AFC_PANEL
  return laneReady(lane) ? null : NO_FILAMENT_IN_LANE
}

// What the AFC panel calls a ready lane: one with filament loaded into it and seen by its sensor.
function laneReady (lane) {
  return lane.load === true && lane.prep === true
}

function openLaneSpool (panel, lane) {
  const laneBody = findLaneBody(panelAfcLink(panel).tile, lane.name)
  if (laneBody) laneBody.onFilamentClick()
  else panelApi(panel).notify(NO_LANE_IN_AFC_PANEL)
}

// The lane body is the AFC panel part that owns a lane's spool click, in both UIs, and knows its
// lane by the name it is given.
export function findLaneBody (afcTile, laneName) {
  if (!afcTile) return undefined
  return componentTree(afcTile).find(component => typeof component.onFilamentClick === 'function' && component.name === laneName)
}

function componentTree (component) {
  return [component, ...component.$children.flatMap(componentTree)]
}

// The same command the AFC panel sends: the button unloads a lane whose tool is loaded, and
// loads it otherwise.
export function toolChange (lane) {
  if (lane.tool_loaded === true) return { label: 'Unload', script: `TOOL_UNLOAD LANE=${lane.name}` }
  return { label: 'Load', script: `CHANGE_TOOL LANE=${lane.name}` }
}

// The AFC panel offers Load and Unload only on a ready lane, and never during a print.
export function toolChangeOffReason (printer, lane) {
  if (isPrinting(printer)) return NOT_WHILE_PRINTING
  return laneReady(lane) ? null : NO_FILAMENT_IN_LANE
}

function isPrinting (printer) {
  return printer?.print_stats?.state === 'printing'
}

function toolChangeButton (createElement, panel, lane) {
  const api = panelApi(panel)
  const change = toolChange(lane)
  return textButton(createElement, panel, change.label, toolChangeOffReason(api.printer, lane), () => sendGcode(api, change.script))
}

// On the U1 a lane can only be ejected while its tool is mounted, and never during a print.
export function ejectOffReason (printer, lane) {
  if (isPrinting(printer)) return NOT_WHILE_PRINTING
  if (lane.name !== printer?.AFC?.current_lane) return ONLY_THE_TOOL_IN_USE
  return null
}

function ejectButton (createElement, panel, lane) {
  const api = panelApi(panel)
  return textButton(createElement, panel, 'Eject', ejectOffReason(api.printer, lane), () => sendGcode(api, `LANE_UNLOAD LANE=${lane.name}`))
}

// Vuetify's button is not registered by name in both UIs, so the button is drawn as the plain
// element Vuetify itself draws.
function panelButton (createElement, panel, button) {
  const isOff = Boolean(button.offReason)
  return createElement('button', {
    class: [BUTTON_LOOKS[button.look], themeClass(panel), isOff ? 'v-btn--disabled' : ''],
    attrs: { type: 'button', disabled: isOff, title: button.offReason || button.label, 'aria-label': button.label },
    on: { click: button.onClick }
  }, [createElement('span', { class: 'v-btn__content' }, [button.content])])
}

function textButton (createElement, panel, label, offReason, onClick) {
  return panelButton(createElement, panel, { look: 'text', label, offReason, content: label, onClick })
}

const BUTTON_LOOKS = Object.freeze({
  text: 'v-btn v-btn--text v-btn--rounded v-size--small ml-2',
  icon: 'v-btn v-btn--icon v-btn--round v-size--small mx-1',
  swatch: 'v-btn v-btn--icon v-btn--round v-size--small mr-2'
})

function themeClass (panel) {
  return panel.$vuetify.theme.dark ? 'theme--dark' : 'theme--light'
}

function icon (createElement, iconPath, degreesTurned) {
  return createElement('svg', {
    attrs: { viewBox: '0 0 24 24', width: '18', height: '18' },
    style: { fill: 'currentColor', transform: `rotate(${degreesTurned}deg)` }
  }, [createElement('path', { attrs: { d: iconPath } })])
}

function sendGcode (api, script) {
  return api.gcode(script).catch(error => api.notify(errorText(error)))
}

// Both UIs reject a socket call with Moonraker's plain { code, message } record, not an Error,
// and with nothing at all when the socket is closed.
function errorText (error) {
  if (typeof error?.message === 'string') return error.message
  return error === undefined ? NO_ANSWER : String(error)
}

// The Spoolman helper registers the SH_ gcode commands, and Klipper publishes every registered
// command in its gcode object, so a printer without that plugin gets no Spoolman buttons at all.
export function offeredActions (printer) {
  return registeredActions(printer, LANE_ACTIONS)
}

export function headerActions (printer) {
  return registeredActions(printer, HEADER_ACTIONS)
}

function registeredActions (printer, actions) {
  const registered = printer?.gcode?.commands ?? {}
  return actions.filter(action => action.command in registered)
}

function spoolmanBar (createElement, panel, lane, spool) {
  const actions = offeredActions(panelApi(panel).printer)
  if (actions.length === 0 || !Number.isInteger(lane.lane)) return createElement()
  const spoolIsKnown = Boolean(spool)
  const isOpen = barIsOpen(panel.barMemory, lane.name, spoolIsKnown)
  const buttons = actions.map(action => laneActionButton(createElement, panel, lane, spoolIsKnown, action))
  const buttonRow = isOpen ? [createElement('div', { class: 'd-flex justify-center align-center flex-wrap' }, buttons)] : []
  return createElement('div', [...buttonRow, collapseStrip(createElement, panel, lane.name, spoolIsKnown, isOpen)])
}

// The bar remembers whether a person opened or closed it, per lane. The moment the lane's spool
// stops or starts being one Spoolman knows, that is forgotten and the bar goes back to its own
// answer: open when the spool is unknown, because that is when there is something to do.
export function barIsOpen (barMemory, laneName, spoolIsKnown) {
  const remembered = barMemory[laneName]
  return remembered?.spoolWasKnown === spoolIsKnown ? remembered.open : !spoolIsKnown
}

function rememberBar (panel, laneName, spoolWasKnown, open) {
  panel.barMemory = { ...panel.barMemory, [laneName]: { open, spoolWasKnown } }
}

function collapseStrip (createElement, panel, laneName, spoolIsKnown, isOpen) {
  return createElement('div', {
    class: ['d-flex justify-center align-center', themeClass(panel)],
    style: { cursor: 'pointer', height: '16px', opacity: '0.6' },
    attrs: { title: isOpen ? 'Hide the spool buttons' : 'Show the spool buttons' },
    on: { click: () => rememberBar(panel, laneName, spoolIsKnown, !isOpen) }
  }, [icon(createElement, ICON_PATHS.collapse, isOpen ? 0 : 180)])
}

// A lane already on a spool Spoolman knows has nothing to add, so Add is drawn off and says why,
// instead of making a second spool for a reel that already has one.
function laneActionButton (createElement, panel, lane, spoolIsKnown, action) {
  return panelButton(createElement, panel, {
    look: 'icon',
    label: action.label,
    offReason: spoolIsKnown ? action.offWhenSpoolIsKnown : null,
    content: icon(createElement, action.iconPath, 0),
    onClick: () => runLaneAction(panel, lane, action)
  })
}

function runLaneAction (panel, lane, action) {
  if (action.addsSpool) return addSpoolFromTag(panel, lane, action)
  refreshSpoolList(panel)
  panel.choice = { laneName: lane.name, command: action.command, label: action.label }
}

function spoolStore (panel) {
  return SPOOL_STORES.find(store => store.holdsSpools(panel.$store.state))
}

function spoolList (panel) {
  return spoolStore(panel)?.spools(panel.$store.state) ?? []
}

function knownSpool (panel, spoolId) {
  if (spoolId == null) return undefined
  return spoolList(panel).find(spool => spool.id === spoolId)
}

// The list is what the browser fetched from Spoolman when the page loaded, so a spool added in
// Spoolman since is missing from it until it is fetched again.
function refreshSpoolList (panel) {
  const store = spoolStore(panel)
  if (!store) return
  Promise.resolve(panel.$store.dispatch(store.refresh)).catch(error => panelApi(panel).notify(errorText(error)))
}

// The chooser is a plain select: neither UI's own spool dialog can be opened from outside it in
// both UIs, and the select lists the same spools the UI itself lists.
function spoolChooser (createElement, panel, lane) {
  const choice = panel.choice
  if (choice?.laneName !== lane.name) return createElement()
  const options = spoolList(panel).map(spool => createElement('option', { attrs: { value: String(spool.id) } }, spoolLabel(spool)))
  return createElement('div', { class: 'd-flex align-center pt-1' }, [
    createElement('select', {
      style: { flex: '1 1 auto', minWidth: 0, padding: '4px', color: 'inherit', background: 'transparent', border: '1px solid currentColor', borderRadius: '4px', colorScheme: panel.$vuetify.theme.dark ? 'dark' : 'light' },
      attrs: { 'aria-label': `${choice.label}: pick a spool` },
      on: { change: event => pickSpool(panel, lane, event.target.value) }
    }, [createElement('option', { attrs: { value: '', disabled: true, selected: true } }, `${choice.label}: pick a spool`), ...options]),
    textButton(createElement, panel, 'Cancel', null, () => { panel.choice = null })
  ])
}

export function spoolLabel (spool) {
  const filament = spool.filament ?? {}
  const words = [filament.vendor?.name, filament.name].filter(Boolean).join(' ')
  const material = filament.material ? ` (${filament.material})` : ''
  return `#${spool.id} ${words}${material}`.trim()
}

function pickSpool (panel, lane, spoolId) {
  const choice = panel.choice
  if (!spoolId || !choice) return
  panel.choice = null
  sendGcode(panelApi(panel), `${choice.command} CHANNEL=${lane.lane} SPOOL=${spoolId}`)
}

function addSpoolFromTag (panel, lane, action) {
  const api = panelApi(panel)
  waitForNewValue(panel, () => laneByName(api.printer, lane.name)?.spool_id, ADD_ANSWER_WAIT_MS)
    .then(spoolId => (spoolId == null ? undefined : announceAddedSpool(panel, lane.name, spoolId)))
  sendGcode(api, `${action.command} CHANNEL=${lane.lane}`)
}

// The lane's spool reaches the browser with the refreshed list, a moment after the printer has
// answered, so the message waits for it instead of reading the list from before.
function announceAddedSpool (panel, laneName, spoolId) {
  refreshSpoolList(panel)
  rememberBar(panel, laneName, Boolean(knownSpool(panel, spoolId)), false)
  const readSpool = () => knownSpool(panel, spoolId)
  const spoolArrives = readSpool() ? Promise.resolve(readSpool()) : waitForNewValue(panel, readSpool, SPOOL_LIST_WAIT_MS)
  return spoolArrives.then(spool => panelApi(panel).notify(spoolAddedMessage(spool)))
}

// Spoolman reports what is left on a spool only when its filament carries a weight.
export function spoolAddedMessage (spool) {
  return spool && spool.remaining_weight == null ? SPOOL_ADDED_WITH_NO_WEIGHT : SPOOL_ADDED
}

// Settles with the first value the watched read changes to, or with undefined once the wait is
// over. Vue runs a watcher after the change, never inside $watch itself, so the record is complete
// by then.
function waitForNewValue (panel, readValue, waitMs) {
  return new Promise(settle => startWaiting(panel, readValue, waitMs, settle))
}

function startWaiting (panel, readValue, waitMs, settle) {
  const wait = { settle, stopWatching: null, givingUp: null }
  wait.stopWatching = panel.$watch(readValue, value => settleOnValue(wait, value))
  wait.givingUp = setTimeout(() => finishWaiting(wait, undefined), waitMs)
}

function settleOnValue (wait, value) {
  if (value == null) return
  finishWaiting(wait, value)
}

function finishWaiting (wait, value) {
  clearTimeout(wait.givingUp)
  wait.stopWatching()
  wait.settle(value)
}

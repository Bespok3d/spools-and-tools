// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The plain parts every view of the tile draws with: buttons, dialogs, the theme's colours, and the
// one way to send a gcode command. Vuetify's own components are not registered by name in both UIs,
// so they are drawn as the plain elements Vuetify itself draws, with Vuetify's classes.

import { lucideIcon } from './icons.mjs'

export const NO_ANSWER = 'No answer from the printer.'
export const TINT_CLASSES = Object.freeze({ primary: 'primary--text', muted: 'text--secondary', error: 'error--text' })
export const LIST_ITEM_STYLE = Object.freeze({ width: '100%', minHeight: '36px', padding: '6px 12px', textAlign: 'left', fontFamily: 'inherit', fontSize: '14px' })
export const OVERLAY_EDGES = Object.freeze({ position: 'fixed', top: 0, right: 0, bottom: 0, left: 0 })
export const DIALOG_BACKDROP = Object.freeze({ ...OVERLAY_EDGES, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(33, 33, 33, 0.46)' })
export const DIALOG_BOX = Object.freeze({ width: 'calc(100% - 48px)', maxWidth: '420px', maxHeight: '80vh', display: 'flex', flexDirection: 'column', borderRadius: '4px' })

// Vue hands a component's own options to its instances, so each view finds the api there.
export function tileApi (view) {
  return view.$options.spoolsAndTools.api
}

export function tileSpoolmanLink (view) {
  return view.$options.spoolsAndTools.spoolmanLink
}

// The host's own neutral: white on its dark theme, black on its light one.
export function neutralColour (view, alpha) {
  const channel = view.$vuetify.theme.dark ? 255 : 0
  return `rgba(${channel}, ${channel}, ${channel}, ${alpha})`
}

export function dividerColour (view) {
  return neutralColour(view, 0.12)
}

export function themeClass (view) {
  return view.$vuetify.theme.dark ? 'theme--dark' : 'theme--light'
}

// Vuetify turns pointer events off on a disabled button, which would hide its reason; the button's
// own disabled attribute still stops the click.
export function iconButton (createElement, view, button) {
  const isOff = Boolean(button.offReason)
  return createElement('button', {
    class: ['v-btn v-btn--icon v-btn--round', themeClass(view), TINT_CLASSES[button.tint] ?? '', isOff ? 'v-btn--disabled' : '', button.isOn ? 'v-btn--active' : ''],
    style: { width: '32px', height: '32px', pointerEvents: 'auto', ...button.style },
    attrs: { type: 'button', disabled: isOff, title: button.offReason || button.hint || button.label, 'aria-label': button.label, 'aria-pressed': button.isOn === undefined ? undefined : String(button.isOn) },
    on: { click: button.onClick }
  }, [createElement('span', { class: 'v-btn__content' }, [lucideIcon(createElement, button.icon, 16)])])
}

export function textButton (createElement, view, button) {
  return createElement('button', {
    class: ['v-btn v-btn--text v-size--default', themeClass(view), TINT_CLASSES[button.tint]],
    attrs: { type: 'button' },
    on: { click: button.onClick }
  }, [createElement('span', { class: 'v-btn__content' }, button.label)])
}

export function dialogFrame (createElement, view, close, content) {
  return createElement('div', { style: DIALOG_BACKDROP, on: { click: event => closeOnShade(event, close) } }, [
    createElement('div', { class: ['v-card v-sheet elevation-24', themeClass(view)], attrs: { role: 'dialog', 'aria-modal': 'true' }, style: DIALOG_BOX }, content)
  ])
}

function closeOnShade (event, close) {
  if (event.target === event.currentTarget) close()
}

export function dialogTitle (createElement, title) {
  return createElement('div', { class: 'text-h6', style: { padding: '16px 16px 8px' } }, title)
}

export function dialogActions (createElement, buttons) {
  return createElement('div', { class: 'd-flex justify-end', style: { gap: '8px', padding: '8px' } }, buttons)
}

export function sendGcode (api, script) {
  return api.gcode(script).catch(error => api.notify(errorText(error)))
}

// Both UIs reject a socket call with Moonraker's plain { code, message } record, not an Error,
// and with nothing at all when the socket is closed.
export function errorText (error) {
  if (typeof error?.message === 'string') return error.message
  return error === undefined ? NO_ANSWER : String(error)
}

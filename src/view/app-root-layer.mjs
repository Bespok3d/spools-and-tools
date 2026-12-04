// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Mainsail's title bar contains its layout and clips, which boxes in a fixed dialog drawn inside
// it. Like Vuetify's own dialogs, the content moves out to the page's app root, while the layer's
// own element stays where Vue placed it, hidden so it takes no room in the title bar's row. Not
// frozen, because Vue caches the built component on the options object itself.

export const APP_ROOT_LAYER = {
  name: 'spools-and-tools-app-root-layer',
  render: renderAppRootLayer,
  mounted: moveContentToAppRoot,
  beforeDestroy: removeMovedContent
}

function renderAppRootLayer (createElement) {
  return createElement('span', { class: 'd-none' }, this.$slots.default)
}

function moveContentToAppRoot () {
  this.movedContent = this.$el.firstElementChild
  appRootOf(this.$el.ownerDocument).appendChild(this.movedContent)
}

function removeMovedContent () {
  this.movedContent.remove()
}

export function appRootOf (page) {
  return page.querySelector('[data-app]') ?? page.body
}

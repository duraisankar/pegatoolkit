<script lang="ts" module>
  // Drawn on a 16 by 16 grid. Kept in the bundle so icons paint with their button: no request, and the CSP allows no data: images.
  const PATHS = {
    tree: 'M2.5 3h4M4 3v10h2.5M4 8h2.5M8.5 8h5M8.5 13h5',
    table: 'M2 3h12v10H2zM2 6.5h12M6.5 6.5V13',
    waterfall: 'M2 3.5h6M5 8h6M9 12.5h5',
    overview: 'M2.5 13.5h11M4 11V8M8 11V3M12 11V6',
    compare: 'M1.5 3.6h3.8V1.5L8.8 5 5.3 8.5V6.4H1.5zM14.5 12.4h-3.8v2.1L7.2 11l3.5-3.5v2.1h3.8z',
    expand: 'M4.5 6L8 2.5 11.5 6M4.5 10L8 13.5l3.5-3.5',
    collapse: 'M4.5 2.5L8 6l3.5-3.5M4.5 13.5L8 10l3.5 3.5',
    search: 'M11 7a4 4 0 1 1-8 0a4 4 0 0 1 8 0M10 10l3.5 3.5',
    up: 'M8 13V3M4 7l4-4 4 4',
    down: 'M8 3v10M4 9l4 4 4-4',
    back: 'M13 8H3M7 4L3 8l4 4',
    filter: 'M2 3h12L9.5 8.5v4l-3 1.5V8.5z',
    problem: 'M8 2.5l6.5 11h-13zM8 6.5v3M8 11.5v.01',
    details: 'M2 3h12v10H2zM2 9h12',
    page: 'M3.5 2h6L12.5 5v9h-9zM9.5 2v3h3M6 8h4M6 10.8h4',
    settings: 'M7.2 3.2L7.3 1.5L8.7 1.5L8.8 3.2L10.9 4L12.1 3L13 3.9L12 5.1L12.8 7.2L14.5 7.3L14.5 8.7L12.8 8.8L12 10.9L13 12.1L12.1 13L10.9 12L8.8 12.8L8.7 14.5L7.3 14.5L7.2 12.8L5.1 12L3.9 13L3 12.1L4 10.9L3.2 8.8L1.5 8.7L1.5 7.3L3.2 7.2L4 5.1L3 3.9L3.9 3L5.1 4zM9.9 8a1.9 1.9 0 1 1-3.8 0a1.9 1.9 0 0 1 3.8 0',
    syntax: 'M5 4.5L1.5 8 5 11.5M11 4.5L14.5 8 11 11.5M9.2 3L6.8 13',
    open: 'M2 13V3h4.5L8 5h6v8z',
    demo: 'M4.5 2.8v10.4L13 8z',
    contact: 'M2 3h12v8H7l-3.5 3v-3H2zM5 6h6M5 8.5h4',
    keyboard: 'M1.5 4h13v8h-13zM4 7v.01M6.7 7v.01M9.3 7v.01M12 7v.01M5 9.7h6',
    close: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
    zoomIn: 'M11 7a4 4 0 1 1-8 0a4 4 0 0 1 8 0M10 10l3.5 3.5M7 5.4v3.2M5.4 7h3.2',
    zoomOut: 'M11 7a4 4 0 1 1-8 0a4 4 0 0 1 8 0M10 10l3.5 3.5M5.4 7h3.2',
    fit: 'M2 3v10M14 3v10M4.5 8h7M6.5 6l-2 2 2 2M9.5 6l2 2-2 2',
    time: 'M14 8a6 6 0 1 1-12 0a6 6 0 0 1 12 0M8 4.5V8l2.5 1.5',
    focus: 'M2.5 5.5v-3h3M10.5 2.5h3v3M13.5 10.5v3h-3M5.5 13.5h-3v-3M10 8a2 2 0 1 1-4 0a2 2 0 0 1 4 0',
    path: 'M2.5 3h4v5h4v5M8 10.5l2.5 2.5 2.5-2.5',
    swap: 'M2.5 5.5h10M10 3l2.5 2.5L10 8M13.5 10.5h-10M6 8l-2.5 2.5L6 13',
    light: 'M10.8 8a2.8 2.8 0 1 1-5.6 0a2.8 2.8 0 0 1 5.6 0M8 1.5v1M8 13.5v1M1.5 8h1M13.5 8h1M3.4 3.4l.7.7M11.9 11.9l.7.7M12.6 3.4l-.7.7M4.1 11.9l-.7.7',
    dark: 'M13.5 9.5a6 6 0 1 1-7-7a4.8 4.8 0 0 0 7 7z',
    colour: 'M8 2c2.5 3 4 5 4 7a4 4 0 0 1-8 0c0-2 1.5-4 4-7z',
    copy: 'M5.5 5.5h8v8h-8zM3.5 10.5h-1v-8h8v1',
    bookmark: 'M4.5 2.5h7v11L8 10.5l-3.5 3z',
    save: 'M8 2.5v8M4.5 7L8 10.5 11.5 7M2.5 13.5h11',
    line: 'M6 2.5l-1.5 11M11.5 2.5L10 13.5M3 6h11M2 10h11',
    check: 'M3 8.5l3.5 3.5L13 4.5',
    chevron: 'M3.5 6L8 10.5 12.5 6',
    caret: 'M4.5 6.5h7L8 10z',
    apps: 'M2 2h1v1h-1zM7.5 2h1v1h-1zM13 2h1v1h-1zM2 7.5h1v1h-1zM7.5 7.5h1v1h-1zM13 7.5h1v1h-1zM2 13h1v1h-1zM7.5 13h1v1h-1zM13 13h1v1h-1z',
    columns: 'M2 3h12v10H2zM6 3v10M10 3v10',
    grip: 'M6 4v.01M10 4v.01M6 8v.01M10 8v.01M6 12v.01M10 12v.01',
    info: 'M14 8a6 6 0 1 1-12 0a6 6 0 0 1 12 0M8 7.5V11M8 5v.01',
    logs: 'M2.5 3.5v.01M2.5 6.5v.01M2.5 9.5v.01M2.5 12.5v.01M5.5 3.5h8M5.5 6.5h6M5.5 9.5h8M5.5 12.5h4',
    groups: 'M2.5 3h11v3h-11zM4 8.5h8M5.5 11h5M7 13.5h2',
    exclude: 'M14 8a6 6 0 1 1-12 0a6 6 0 0 1 12 0M3.8 3.8l8.4 8.4',
    wrap: 'M2 3.5h12M2 8h9.7a2.2 2.2 0 0 1 0 4.5H8M9.7 10.8L8 12.5l1.7 1.7M2 12.5h3',
    lines: 'M2 8h12M4 4h8M4 12h8M5 1.8h6M5 14.2h6',
    prev: 'M10.5 3.5L6 8l4.5 4.5',
    next: 'M6 3.5L10.5 8 6 12.5',
    newTab: 'M9.5 2.5h4v4M13.5 2.5L7.5 8.5M11.5 9.5v4h-9v-9h4',
    cloudOff: 'M4.5 12.5a3 3 0 0 1-.3-6a4 4 0 0 1 7.6 0a3 3 0 0 1-.3 6zM2 2l12 12',
    storageOff: 'M13 4a5 2 0 1 1-10 0a5 2 0 0 1 10 0M3 4v8a5 2 0 0 0 10 0V4M1.5 2.5l13 11',
    computer: 'M3 3h10v7.5H3zM1.5 13h13',
    cookieOff: 'M8 2a6 6 0 1 0 6 6a2.6 2.6 0 0 1-3.2-2.8A2.6 2.6 0 0 1 8 2M5 7.8v.01M7.5 11v.01M10.8 8.8v.01M2 2l12 12',
    globeOff: 'M14 8a6 6 0 1 1-12 0a6 6 0 0 1 12 0M2 8h12M8 2c-3.2 3.5-3.2 8.5 0 12c3.2-3.5 3.2-8.5 0-12M2 2l12 12',
  }
  export type IconName = keyof typeof PATHS
</script>

<script lang="ts">
  let { name, class: cls = '' }: { name: IconName; class?: string } = $props()
</script>

<!-- Decoration only: the control it sits in carries the name. -->
<svg class="pointer-events-none shrink-0 {cls}" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>

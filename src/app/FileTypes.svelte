<!-- The kinds of files a tool opens: a drawn file for each, with its ending as a label. -->
<script lang="ts">
  let { formats }: { formats: string[] } = $props()

  const ZIPPER = 'M24 4v4M28 8v4M24 12v4M28 16v4M24 20v4M28 24v4M23 28h6v6h-6z'
  const LINES = 'M16 20h12M16 27h20M16 34h16'
  /** What is drawn on the file. Others get lines of text. */
  const MARKS: Record<string, string> = {
    '.zip': ZIPPER,
    '.gz': ZIPPER,
    '.xml': 'M20 20l-6 6 6 6M32 20l6 6-6 6M28 18l-4 16',
    '.json': 'M20 20c-4 0-3 3-3 5s-3 2-3 2 3 0 3 2-1 5 3 5M32 20c4 0 3 3 3 5s3 2 3 2-3 0-3 2 1 5-3 5',
    '.log': 'M15 20h2M21 20h10M15 27h2M21 27h16M15 34h2M21 34h12',
  }
</script>

<ul class="flex flex-wrap justify-center gap-3" aria-label="File types">
  {#each formats as f (f)}
    <li class="relative">
      <svg width="52" height="64" viewBox="0 0 52 64" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M8 2h26l10 10v50H8zM34 2v10h10" />
        <path d={MARKS[f] ?? LINES} />
      </svg>
      <span class="text-drop-ink absolute bottom-2 left-0 rounded-xs bg-white px-1.5 font-mono text-xs leading-4 font-semibold uppercase">{f.slice(1)}</span>
    </li>
  {/each}
</ul>

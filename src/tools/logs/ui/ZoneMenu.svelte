<!-- The time zone that times are shown in, and the one the log was written in. -->
<script lang="ts" module>
  /** Cities that browsers still list under an old name. */
  const RENAMED: Record<string, string> = { Calcutta: 'Kolkata', Katmandu: 'Kathmandu', Kiev: 'Kyiv', Rangoon: 'Yangon', Saigon: 'Ho Chi Minh City' }
  const city = (zone: string) => {
    const name = zone.slice(zone.indexOf('/') + 1)
    return (RENAMED[name] ?? name).replaceAll('_', ' ')
  }
  const own = Intl.DateTimeFormat().resolvedOptions().timeZone
  /** Zones by part of the world. The city comes first in a name, so that typing it finds it. */
  const regions = new Map<string, string[]>()
  for (const zone of Intl.supportedValuesOf('timeZone')) {
    const [region, name] = zone.split('/')
    if (name) regions.set(region, [...(regions.get(region) ?? []), zone])
  }
</script>

<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import Menu from '#shared/ui/Menu.svelte'
  import { logs } from './state.svelte.ts'

  const zones = $derived(logs.display.zones)
</script>

{#snippet all()}
  <option value="UTC">UTC</option>
  {#if own !== 'UTC'}<option value={own}>{city(own)} (your time zone)</option>{/if}
  {#each regions as [region, list] (region)}
    <optgroup label={region}>
      {#each list.filter((z) => z !== own) as z (z)}<option value={z}>{city(z)}</option>{/each}
    </optgroup>
  {/each}
{/snippet}

<Menu label="Time zone">
  {#snippet button()}{zones.shown ? `${city(zones.shown)} time` : 'Time as logged'}<Icon name="chevron" class="size-3" />{/snippet}
  <div class="flex w-80 flex-col gap-2 p-3">
    <label class="flex items-center justify-between gap-2">Show times in
      <select class="field w-44" value={zones.shown} onchange={(e) => logs.setZones({ ...zones, shown: e.currentTarget.value })}>
        <option value="">As logged</option>
        {@render all()}
      </select>
    </label>
    {#if zones.shown}
      <label class="flex items-center justify-between gap-2">Logs are written in
        <select class="field w-44" value={zones.written} onchange={(e) => logs.setZones({ ...zones, written: e.currentTarget.value })}>{@render all()}</select>
      </label>
      <p class="text-soft text-xs">Logs do not name their time zone. Pega Cloud writes UTC; other servers often use their local time. Times inside messages stay as they are.</p>
    {/if}
  </div>
</Menu>

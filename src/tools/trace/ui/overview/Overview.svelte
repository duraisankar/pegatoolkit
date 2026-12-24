<script lang="ts">
  import { lists } from '../panels.ts'
  import { app } from '../state.svelte.ts'
  import Tabs from '../Tabs.svelte'
  import ReportList from './ReportList.svelte'

  const tabs = $derived(lists())
  const Content = $derived(tabs.find((x) => x.id === app.list)?.content)
  const report = $derived(app.reports.find((r) => r.id === app.list))
</script>

<div class="bg-chrome border-line flex shrink-0 border-b px-1">
  <Tabs {tabs} current={app.list} label="Overview" panel="overview" pick={(id) => (app.list = id)} />
</div>
<div id="overview" class="min-h-0 flex-1 overflow-auto" role="tabpanel" aria-labelledby="tab-{app.list}" tabindex="0">
  {#if report}{#key report.id}<ReportList {report} />{/key}{:else if Content}<Content />{/if}
</div>

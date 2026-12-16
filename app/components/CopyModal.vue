<template>
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50" @click.self="$emit('close')">
    <div class="card max-w-2xl w-full max-h-[90vh] overflow-y-auto">
      <div class="flex justify-between items-start mb-4">
        <div>
          <h2 class="text-2xl font-bold text-evergreen-900">
            {{ mode === 'week' ? 'Copy from Another Week' : `Copy a Meal to ${targetDayName}` }}
          </h2>
          <p class="text-sm text-evergreen-600 mt-1">
            {{ mode === 'week'
              ? 'Pick a week to copy all of its meals into this week.'
              : 'Pick any planned meal to copy onto this day.' }}
          </p>
        </div>
        <button @click="$emit('close')" class="text-gray-400 hover:text-gray-600 text-2xl">×</button>
      </div>

      <div v-if="loading" class="text-center py-8 text-evergreen-600">Loading menus...</div>

      <div v-else-if="!sourceMenus.length" class="text-center py-8 text-slate-500">
        No other meals found to copy from yet.
      </div>

      <!-- Copy from week -->
      <div v-else-if="mode === 'week'" class="space-y-3">
        <label
          v-for="m in sourceMenus"
          :key="m.id"
          class="block border rounded-lg p-3 cursor-pointer transition-colors"
          :class="selectedMenuId === m.id ? 'border-primary-500 bg-primary-50' : 'border-slate-200 hover:border-primary-300'"
        >
          <div class="flex items-center gap-3">
            <input v-model="selectedMenuId" type="radio" :value="m.id" class="accent-primary-600" />
            <div class="flex-1">
              <div class="flex justify-between">
                <span class="font-medium text-evergreen-900">{{ m.label }}</span>
                <span class="text-xs text-slate-500">{{ m.items.length }} meal{{ m.items.length === 1 ? '' : 's' }}</span>
              </div>
              <ul class="mt-1 text-xs text-evergreen-600 grid grid-cols-1 sm:grid-cols-2 gap-x-4">
                <li v-for="item in m.items" :key="item.id">
                  <span class="text-slate-400">{{ shortDay(item.day_of_week) }}:</span> {{ mealName(item) }}
                </li>
              </ul>
            </div>
          </div>
        </label>

        <label v-if="existingItems.length" class="flex items-center gap-2 text-sm text-evergreen-700 pt-2">
          <input v-model="overwrite" type="checkbox" class="accent-primary-600" />
          Replace meals already planned this week
          <span class="text-slate-400">(otherwise only empty days are filled)</span>
        </label>
      </div>

      <!-- Copy from day -->
      <div v-else class="space-y-4">
        <div v-for="m in sourceMenus" :key="m.id">
          <h3 class="text-sm font-semibold text-evergreen-700 mb-2">{{ m.label }}</h3>
          <div class="space-y-2">
            <label
              v-for="item in m.items"
              :key="item.id"
              class="flex items-center gap-3 border rounded-lg p-2 cursor-pointer transition-colors"
              :class="selectedItemId === item.id ? 'border-primary-500 bg-primary-50' : 'border-slate-200 hover:border-primary-300'"
            >
              <input v-model="selectedItemId" type="radio" :value="item.id" class="accent-primary-600" />
              <span class="text-xs text-slate-500 w-10">{{ shortDay(item.day_of_week) }}</span>
              <span class="text-sm text-evergreen-900 flex-1">{{ mealName(item) }}</span>
            </label>
          </div>
        </div>
      </div>

      <p v-if="error" class="text-red-600 text-sm mt-4">{{ error }}</p>

      <div class="flex justify-end gap-3 mt-6">
        <button @click="$emit('close')" class="btn btn-secondary">Cancel</button>
        <button @click="confirm" class="btn btn-primary" :disabled="!canConfirm || copying">
          {{ copying ? 'Copying...' : 'Copy' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { MenuItem } from '~/types/database'

const props = defineProps<{
  mode: 'week' | 'day'
  currentWeekStart: string // ISO date (YYYY-MM-DD) of the week being viewed
  currentMenuId?: string | null
  targetDay?: number | null
  existingItems: MenuItem[]
  copying?: boolean
}>()

const emit = defineEmits<{
  close: []
  copyWeek: [payload: { items: MenuItem[], overwrite: boolean }]
  copyDay: [item: MenuItem]
}>()

const { fetchMenus } = useMenus()
const { formatWeekRange } = useDateHelpers()

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const shortDay = (d: number) => DAY_NAMES[d]?.slice(0, 3) ?? ''
const mealName = (item: any) => item.recipe?.title || item.custom_meal_name || 'Untitled meal'
const targetDayName = computed(() => DAY_NAMES[props.targetDay ?? 0])

const loading = ref(true)
const error = ref('')
const menus = ref<any[]>([])
const selectedMenuId = ref<string | null>(null)
const selectedItemId = ref<string | null>(null)
const overwrite = ref(false)

const sourceMenus = computed(() => {
  return menus.value
    .map(m => {
      let items: MenuItem[] = [...(m.menu_items || [])]
      const isCurrent = m.week_start_date === props.currentWeekStart
      // In day mode, don't offer the target day's own meal
      if (props.mode === 'day' && isCurrent) {
        items = items.filter(i => i.day_of_week !== props.targetDay)
      }
      items.sort((a, b) => a.day_of_week - b.day_of_week)
      const range = formatWeekRange(new Date(m.week_start_date + 'T00:00:00'))
      return {
        id: m.id,
        isCurrent,
        week_start_date: m.week_start_date as string,
        label: isCurrent ? `This week (${range})` : range,
        items
      }
    })
    // Week mode: other weeks only. Day mode: any week, current week first.
    .filter(m => m.items.length && (props.mode === 'day' || !m.isCurrent))
    .sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1
      return b.week_start_date.localeCompare(a.week_start_date)
    })
})

const canConfirm = computed(() =>
  props.mode === 'week' ? !!selectedMenuId.value : !!selectedItemId.value
)

const confirm = () => {
  if (props.mode === 'week') {
    const m = sourceMenus.value.find(m => m.id === selectedMenuId.value)
    if (m) emit('copyWeek', { items: m.items, overwrite: overwrite.value })
  } else {
    for (const m of sourceMenus.value) {
      const item = m.items.find(i => i.id === selectedItemId.value)
      if (item) return emit('copyDay', item)
    }
  }
}

onMounted(async () => {
  try {
    menus.value = (await fetchMenus()) || []
    // Pre-select the most recent previous week for convenience
    if (props.mode === 'week') {
      const prev = sourceMenus.value.find(m => m.week_start_date < props.currentWeekStart)
      selectedMenuId.value = prev?.id ?? sourceMenus.value[0]?.id ?? null
    }
  } catch (e: any) {
    error.value = 'Could not load menus: ' + (e.message || e)
  } finally {
    loading.value = false
  }
})
</script>

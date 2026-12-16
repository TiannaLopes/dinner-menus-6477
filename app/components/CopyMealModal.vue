<template>
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50" @click.self="$emit('close')">
    <div class="card max-w-lg w-full max-h-[90vh] overflow-y-auto">
      <div class="flex justify-between items-start mb-6">
        <div>
          <h2 class="text-2xl font-bold">Copy Meal from Date</h2>
          <p class="text-sm text-evergreen-600 mt-1">
            Into {{ targetDay.dayName }}, {{ targetDay.formatted }}
          </p>
        </div>
        <button @click="$emit('close')" class="text-gray-400 hover:text-gray-600 text-2xl">×</button>
      </div>

      <div class="space-y-4">
        <div>
          <label class="label">Copy the dinner from</label>
          <input v-model="sourceDate" type="date" class="input" />
        </div>

        <p v-if="lookingUp" class="text-evergreen-600 text-sm">Looking up meal...</p>

        <div v-else-if="sourceDate && !sourceItem" class="text-sm text-slate-500">
          No meal was planned on {{ sourceLabel }}.
        </div>

        <div v-else-if="sourceItem" class="border rounded-lg p-4 bg-gray-50">
          <p class="text-xs text-slate-500 mb-1">{{ sourceLabel }}</p>
          <h4 class="font-medium text-evergreen-900">
            {{ sourceItem.recipe?.title || sourceItem.custom_meal_name }}
          </h4>
          <p v-if="sourceItem.notes" class="text-sm text-evergreen-600 mt-1">{{ sourceItem.notes }}</p>
          <p v-if="sourceItem.ingredients?.length" class="text-xs text-slate-500 mt-2">
            {{ sourceItem.ingredients.length }} ingredient{{ sourceItem.ingredients.length === 1 ? '' : 's' }}
          </p>
        </div>

        <p v-if="error" class="text-red-600 text-sm">{{ error }}</p>

        <div class="flex space-x-3 pt-2">
          <button
            type="button"
            class="btn btn-primary"
            :disabled="!sourceItem || saving"
            @click="copy"
          >
            {{ saving ? 'Copying...' : 'Copy Meal' }}
          </button>
          <button type="button" @click="$emit('close')" class="btn btn-secondary">
            Cancel
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { MenuItem } from '~/types/database'

const props = defineProps<{
  menuId: string
  targetDay: {
    dayName: string
    formatted: string
    dayOfWeek: number
    date: Date
  }
}>()

const emit = defineEmits<{
  close: []
  saved: []
}>()

const { fetchMenuByWeek, copyMealToDay } = useMenus()
const { getWeekStart, toISODate, parseLocalDate, getDayOfWeekIndex, toLocalInputDate, formatDate } = useDateHelpers()

// Default to the same day one week earlier
const defaultSource = new Date(props.targetDay.date)
defaultSource.setDate(defaultSource.getDate() - 7)

const sourceDate = ref(toLocalInputDate(defaultSource))
const sourceItem = ref<(MenuItem & { recipe?: any }) | null>(null)
const lookingUp = ref(false)
const saving = ref(false)
const error = ref('')

const sourceLabel = computed(() =>
  sourceDate.value ? formatDate(parseLocalDate(sourceDate.value)) : ''
)

const lookup = async () => {
  sourceItem.value = null
  error.value = ''
  if (!sourceDate.value) return

  lookingUp.value = true
  try {
    const date = parseLocalDate(sourceDate.value)
    const weekStart = toISODate(getWeekStart(date))
    const menu = await fetchMenuByWeek(weekStart)
    const dayIndex = getDayOfWeekIndex(date)
    sourceItem.value = menu?.menu_items?.find((i: MenuItem) => i.day_of_week === dayIndex) || null
  } catch (e: any) {
    error.value = e.message || 'Could not look up that date'
  } finally {
    lookingUp.value = false
  }
}

watch(sourceDate, lookup, { immediate: true })

const copy = async () => {
  if (!sourceItem.value) return
  saving.value = true
  error.value = ''
  try {
    await copyMealToDay(sourceItem.value, props.menuId, props.targetDay.dayOfWeek)
    emit('saved')
  } catch (e: any) {
    error.value = e.message || 'Error copying meal'
  } finally {
    saving.value = false
  }
}
</script>

import type { WeeklyMenu, MenuItem, MenuStatus } from '~/types/database'

export const useMenus = () => {
  const supabase = useSupabaseClient()
  const user = useSupabaseUser()

  const fetchMenus = async () => {
    const { data, error } = await supabase
      .from('weekly_menus')
      .select(`
        *,
        menu_items (
          *,
          recipe:recipes (*)
        )
      `)
      .order('week_start_date', { ascending: false })
    
    if (error) throw error
    return data
  }

  const fetchMenuById = async (id: string) => {
    const { data, error } = await supabase
      .from('weekly_menus')
      .select(`
        *,
        menu_items (
          *,
          recipe:recipes (*)
        )
      `)
      .eq('id', id)
      .single()
    
    if (error) throw error
    return data
  }

  const fetchMenuByWeek = async (weekStart: string) => {
    const { data, error } = await supabase
      .from('weekly_menus')
      .select(`
        *,
        menu_items (
          *,
          recipe:recipes (*)
        )
      `)
      .eq('week_start_date', weekStart)
      .single()
    
    if (error && error.code !== 'PGRST116') throw error
    return data
  }

  const createMenu = async (weekStart: string) => {
    const { data, error } = await supabase
      .from('weekly_menus')
      .insert({
        week_start_date: weekStart,
        created_by: user.value?.id,
        status: 'draft'
      })
      .select()
      .single()
    
    if (error) throw error
    return data as WeeklyMenu
  }

  const updateMenuStatus = async (menuId: string, status: MenuStatus, comment?: string) => {
    const { data, error } = await supabase
      .from('weekly_menus')
      .update({
        status,
        updated_at: new Date().toISOString()
      })
      .eq('id', menuId)
      .select()
      .single()
    
    if (error) throw error

    // Log status change
    await supabase.from('menu_status_log').insert({
      menu_id: menuId,
      status,
      changed_by: user.value?.id,
      comment
    })
    
    return data as WeeklyMenu
  }

  const addMenuItem = async (menuItem: Partial<MenuItem>) => {
    const { data, error } = await supabase
      .from('menu_items')
      .insert(menuItem)
      .select()
      .single()
    
    if (error) throw error
    return data as MenuItem
  }

  const updateMenuItem = async (id: string, updates: Partial<MenuItem>) => {
    const { data, error } = await supabase
      .from('menu_items')
      .update(updates)
      .eq('id', id)
      .select()
      .single()
    
    if (error) throw error
    return data as MenuItem
  }

  const deleteMenuItem = async (id: string) => {
    const { error } = await supabase
      .from('menu_items')
      .delete()
      .eq('id', id)
    
    if (error) throw error
  }

  // Copy a meal (recipe / name / ingredients / notes) into a menu on a given day
  const copyMealToDay = async (
    source: Partial<MenuItem>,
    menuId: string,
    dayOfWeek: number
  ) => {
    return addMenuItem({
      menu_id: menuId,
      day_of_week: dayOfWeek,
      meal_type: 'dinner',
      recipe_id: source.recipe_id ?? null,
      custom_meal_name: source.custom_meal_name ?? null,
      ingredients: source.ingredients ?? [],
      notes: source.notes ?? null,
      assigned_to: source.assigned_to ?? null
    })
  }

  // Copy every meal from one week into another menu.
  // Only fills days that don't already have a meal, unless `overwrite` is true.
  const copyWeekMeals = async (
    sourceItems: MenuItem[],
    targetMenuId: string,
    existingItems: MenuItem[] = [],
    overwrite = false
  ) => {
    const occupiedDays = new Set(existingItems.map(i => i.day_of_week))

    if (overwrite) {
      const toReplace = existingItems.filter(i =>
        sourceItems.some(s => s.day_of_week === i.day_of_week)
      )
      if (toReplace.length) {
        const { error } = await supabase
          .from('menu_items')
          .delete()
          .in('id', toReplace.map(i => i.id))
        if (error) throw error
        toReplace.forEach(i => occupiedDays.delete(i.day_of_week))
      }
    }

    const rows = sourceItems
      .filter(s => !occupiedDays.has(s.day_of_week))
      .map(s => ({
        menu_id: targetMenuId,
        day_of_week: s.day_of_week,
        meal_type: 'dinner' as const,
        recipe_id: s.recipe_id,
        custom_meal_name: s.custom_meal_name,
        ingredients: s.ingredients ?? [],
        notes: s.notes,
        assigned_to: s.assigned_to
      }))

    if (!rows.length) return 0

    const { error } = await supabase.from('menu_items').insert(rows)
    if (error) throw error
    return rows.length
  }

  const addComment = async (menuItemId: string, comment: string) => {
    const { data, error } = await supabase
      .from('menu_comments')
      .insert({
        menu_item_id: menuItemId,
        user_id: user.value?.id,
        comment
      })
      .select()
      .single()
    
    if (error) throw error
    return data
  }

  const fetchComments = async (menuItemId: string) => {
    const { data, error } = await supabase
      .from('menu_comments')
      .select(`
        *,
        user:users (name, email)
      `)
      .eq('menu_item_id', menuItemId)
      .order('created_at', { ascending: true })
    
    if (error) throw error
    return data
  }

  return {
    fetchMenus,
    fetchMenuById,
    fetchMenuByWeek,
    createMenu,
    updateMenuStatus,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    copyMealToDay,
    copyWeekMeals,
    addComment,
    fetchComments
  }
}

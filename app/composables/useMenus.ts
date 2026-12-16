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

  // Fields from a menu item that carry over when copying it elsewhere
  const copyableFields = (item: MenuItem) => ({
    meal_type: item.meal_type || 'dinner',
    recipe_id: item.recipe_id,
    custom_meal_name: item.custom_meal_name,
    ingredients: item.ingredients || [],
    notes: item.notes,
    assigned_to: item.assigned_to
  })

  // Copy a single meal into a given day of a target menu, replacing any meal already there
  const copyMenuItemToDay = async (source: MenuItem, targetMenuId: string, targetDay: number) => {
    const { error: delError } = await supabase
      .from('menu_items')
      .delete()
      .eq('menu_id', targetMenuId)
      .eq('day_of_week', targetDay)
    if (delError) throw delError

    return addMenuItem({
      ...copyableFields(source),
      menu_id: targetMenuId,
      day_of_week: targetDay
    } as Partial<MenuItem>)
  }

  // Copy every meal from one menu into another.
  // overwrite=false keeps days in the target that already have a meal.
  const copyMenuItemsToMenu = async (
    sourceItems: MenuItem[],
    targetMenuId: string,
    existingTargetItems: MenuItem[],
    overwrite: boolean
  ) => {
    const occupiedDays = new Set(existingTargetItems.map(i => i.day_of_week))
    const toCopy = sourceItems.filter(i => overwrite || !occupiedDays.has(i.day_of_week))
    if (!toCopy.length) return 0

    if (overwrite) {
      const days = [...new Set(toCopy.map(i => i.day_of_week))]
      const { error: delError } = await supabase
        .from('menu_items')
        .delete()
        .eq('menu_id', targetMenuId)
        .in('day_of_week', days)
      if (delError) throw delError
    }

    const { error } = await supabase
      .from('menu_items')
      .insert(toCopy.map(i => ({
        ...copyableFields(i),
        menu_id: targetMenuId,
        day_of_week: i.day_of_week
      })))
    if (error) throw error
    return toCopy.length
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
    copyMenuItemToDay,
    copyMenuItemsToMenu,
    addComment,
    fetchComments
  }
}

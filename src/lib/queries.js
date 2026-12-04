import { supabase } from "./supabase"

export const keys = {
  walls:      ()      => ["walls"],
  wall:       (id)    => ["walls", id],
  holds:      (url)   => ["holds", url],
  wallRoutes: (wallId) => ["wall-routes", wallId],
  route:      (id)    => ["routes", id],
  ascents:    (id)    => ["ascents", id],
  siblings:   (wallId) => ["siblings", wallId],
  profile:    (id)    => ["profiles", id],
  rankings:       (wallId) => wallId ? ["rankings", wallId] : ["rankings"],
  setterRankings: (wallId) => wallId ? ["setter-rankings", wallId] : ["setter-rankings"],
  myWallAscents: (wallId, userId) => ["my-wall-ascents", wallId, userId],
  myWallFavorites: (wallId, userId) => ["my-wall-favorites", wallId, userId],
  borders: () => ["borders"],
  purchases: (userId) => ["purchases", userId],
}

// PostgREST caps a single response at 1000 rows, so page through everything.
export async function fetchAll(build, pageSize = 1000) {
  const rows = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await build().range(from, from + pageSize - 1)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < pageSize) return rows
  }
}

export const borderQuery = {
  queryKey: keys.borders(),
  staleTime: Infinity,
  queryFn: async () => {
    const { data } = await supabase
      .from("borders")
      .select("id, file, min_pts")
      .order("min_pts")
    return data || []
  },
}

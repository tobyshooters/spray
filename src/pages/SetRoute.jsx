import { useState, useRef } from "react"
import { useParams, useNavigate, useLocation, Link } from "react-router-dom"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { supabase } from "../lib/supabase"
import { keys } from "../lib/queries"
import { useAuth } from "../components/AuthContext"
import WallCanvas from "../components/WallCanvas"
import Header from "../components/Header"

const HOLD_TYPES = ["hand", "start", "finish", "feet"]

const GRADES = ["V0", "V1", "V2", "V3", "V4inho", "V4", "V4ão", "V4asso"]


export default function SetRoute({ isFork = false }) {
  const { id } = useParams()
  const { pathname } = useLocation()
  const fromRoute = pathname.startsWith("/routes/")
  const { data: source, isPending } = useQuery({
    queryKey: keys.route(id),
    enabled: fromRoute,
    queryFn: async () => {
      const { data, error } = await supabase.from("routes").select("*").eq("id", id).single()
      if (error) throw error
      return data
    },
  })

  if (fromRoute && !source) {
    return (
      <div className="page">
        <Header back={{ to: "/walls", label: "muros" }} />
        <p role="status">{isPending ? "loading..." : "não foi possível carregar a via."}</p>
      </div>
    )
  }

  return (
    <RouteEditor
      key={pathname}
      wallId={fromRoute ? source.wall_id : id}
      source={fromRoute ? source : null}
      isFork={isFork}
    />
  )
}

function RouteEditor({ wallId, source, isFork }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isEdit = !!source && !isFork
  const back = source ? { to: `/routes/${source.id}`, label: "via" } : { to: `/walls/${wallId}`, label: "muro" }
  const [holdsMap, setHoldsMap] = useState(() => ({ ...source?.holds_map }))
  const [name, setName] = useState(isEdit ? source.name : "")
  const [grade, setGrade] = useState(source?.grade ?? null)
  const [match, setMatch] = useState(source?.match ?? true)
  const [volumes, setVolumes] = useState(source ? source.volumes || "any" : "holds only")
  const [campus, setCampus] = useState(source?.campus ?? false)
  const [description, setDescription] = useState(source?.description ?? "")
  const [masked, setMasked] = useState(false)

  const { data: hasProfile, isPending: profilePending } = useQuery({
    queryKey: keys.profile(user.id),
    select: (profile) => !!profile?.display_name,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("display_name, avatar_url, border_id, border_id_2")
        .eq("id", user.id)
        .single()
      return data
    },
  })

  const { data: wall } = useQuery({
    queryKey: keys.wall(wallId),
    enabled: !!wallId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("walls")
        .select("*")
        .eq("id", wallId)
        .single()
      return data
    },
  })

  const { data: holds = [] } = useQuery({
    queryKey: keys.holds(wall?.holds_json_url),
    enabled: !!wall?.holds_json_url,
    staleTime: Infinity,
    queryFn: async () => {
      const r = await fetch(wall.holds_json_url)
      return r.json()
    },
  })

  const selectedIds = Object.keys(holdsMap)
  const lastTap = useRef({ id: null, time: 0 })

  function handleHoldTap(holdId) {
    const now = Date.now()
    const isDoubleTap = lastTap.current.id === holdId && now - lastTap.current.time < 400
    lastTap.current = { id: holdId, time: now }

    const current = holdsMap[holdId]
    if (!current && !isDoubleTap) return

    if (!current) {
      setHoldsMap({ ...holdsMap, [holdId]: "hand" })
    } else {
      const idx = HOLD_TYPES.indexOf(current)
      const next = HOLD_TYPES[idx + 1]
      if (next) {
        setHoldsMap({ ...holdsMap, [holdId]: next })
      } else {
        const updatedHolds = { ...holdsMap }
        delete updatedHolds[holdId]
        setHoldsMap(updatedHolds)
      }
    }
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const fields = {
        name, grade, holds_map: holdsMap,
        match, volumes, campus, description,
      }

      if (isEdit) {
        await supabase.from("routes").update(fields).eq("id", source.id).throwOnError()
        return source.id
      }

      const newRoute = { ...fields, wall_id: wallId, setter_id: user.id }
      if (isFork) {
        const { data } = await supabase.from("routes")
          .insert({ ...newRoute, variation_of: source.id, variation_source_name: source.name })
          .select("id")
          .single()
          .throwOnError()
        return data.id
      }

      await supabase.from("routes").insert(newRoute).throwOnError()
      return null
    },
    onSuccess: (routeId) => {
      queryClient.invalidateQueries({ queryKey: keys.wallRoutes(String(wallId)) })
      if (isEdit) {
        queryClient.invalidateQueries({ queryKey: keys.route(String(source.id)) })
      }
      navigate(routeId == null ? back.to : `/routes/${routeId}`)
    },
  })

  const imageUrl = wall?.image_url || ""
  const thumbUrl = wall?.image_thumb_url || ""

  const nameField = (
    <div className={isFork ? "field fork-name" : "field route-name"}>
      <label htmlFor="route-name">nome da via</label>
      <input
        id="route-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
    </div>
  )

  return (
    <div className="page">
      <Header back={back} />

      {isFork && (
        <div className="fork-heading">
          <h1>nova variação</h1>
          <p>Baseada em <Link to={back.to}>{source.name}</Link></p>
          {nameField}
        </div>
      )}

      {imageUrl && (
        <>
          <WallCanvas
            imageUrl={imageUrl}
            thumbUrl={thumbUrl}
            holds={holds}
            selectedIds={selectedIds}
            holdsMap={holdsMap}
            masked={masked}
            maskedIds={selectedIds}
            onHoldTap={masked ? undefined : handleHoldTap}
            editing
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 13 }}>{selectedIds.length} agarras</span>
              <button
                onClick={() => setMasked(!masked)}
                style={{ fontSize: 13, padding: "4px 8px" }}
              >
                {masked ? "editar agarras" : "preview via"}
              </button>
            </div>
          </WallCanvas>
        </>
      )}

      {!isFork && nameField}

      <div className="field">
        <label>descrição (opcional)</label>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      <div className="field">
        <label>grade</label>
        <select
          value={grade ?? ""}
          onChange={(e) => {
            const v = e.target.value
            setGrade(v === "" ? null : parseInt(v))
          }}
        >
          <option value="">--</option>
          {GRADES.map((label, i) => (
            <option key={i} value={i}>{label}</option>
          ))}
        </select>
      </div>

      <div className="field">
        <label>volumes</label>
        <select value={volumes} onChange={(e) => setVolumes(e.target.value)}>
          <option value="any">qualquer</option>
          <option value="holds only">só das agarras</option>
          <option value="none">nenhum</option>
        </select>
      </div>

      <div className="field">
        <label>pode juntar</label>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, textTransform: "none", letterSpacing: 0, color: "var(--fg)" }}>
          <input type="checkbox" className="toggle" checked={match} onChange={(e) => setMatch(e.target.checked)} />
          duas mãos na mesma agarra
        </label>
      </div>

      <div className="field">
        <label>campus</label>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, textTransform: "none", letterSpacing: 0, color: "var(--fg)" }}>
          <input type="checkbox" className="toggle" checked={campus} onChange={(e) => setCampus(e.target.checked)} />
          sem pés
        </label>
      </div>

      {!profilePending && !hasProfile && (
        <p className="error">
          precisas definir o teu nome no <a href="/profile">perfil</a> antes de criar uma via.
        </p>
      )}

      {saveMutation.isError && (
        <p className="error" role="alert">não foi possível guardar a via. tenta novamente.</p>
      )}

      <div className="actions">
        <button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending || !name.trim() || selectedIds.length === 0 || !hasProfile}
        >
          {saveMutation.isPending ? "guardando..." : isEdit ? "atualizar via" : isFork ? "guardar variação" : "guardar via"}
        </button>
        <button onClick={() => navigate(back.to)}>
          cancelar
        </button>
      </div>
    </div>
  )
}

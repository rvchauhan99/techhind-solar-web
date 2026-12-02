"use client"

import { useEffect, useState } from "react"
import { getBasePriceConfig } from "@/services/quotationService"

/**
 * Base price feature flag (platform config `quotation.base_price.enabled`, default off) and the
 * project (extra) commission rate (`commission.project_commission.rate_percent`, null when off).
 * When the flag is off, every base-price / project-commission UI stays hidden.
 * Short-lived module cache so list/detail/planner screens don't refetch on every mount.
 */
const CACHE_TTL_MS = 60 * 1000
const EMPTY = { enabled: false, projectCommissionRate: null }
let cached = { value: null, at: 0, promise: null }

export const fetchBasePriceConfig = async () => {
  const now = Date.now()
  if (cached.value != null && now - cached.at < CACHE_TTL_MS) return cached.value
  if (cached.promise) return cached.promise
  cached.promise = getBasePriceConfig()
    .then((res) => {
      const body = res?.result ?? res?.data ?? res ?? {}
      const rate = Number(body?.project_commission_rate_percent)
      const value = {
        enabled: Boolean(body?.enabled ?? false),
        projectCommissionRate: Number.isFinite(rate) && rate > 0 ? rate : null,
      }
      cached = { value, at: Date.now(), promise: null }
      return value
    })
    .catch(() => {
      cached = { value: null, at: 0, promise: null }
      return EMPTY
    })
  return cached.promise
}

export const fetchBasePriceEnabled = async () => (await fetchBasePriceConfig()).enabled

export const useBasePriceEnabled = () => {
  const [config, setConfig] = useState(cached.value ?? EMPTY)
  const [loading, setLoading] = useState(cached.value == null)

  useEffect(() => {
    let cancelled = false
    fetchBasePriceConfig().then((next) => {
      if (cancelled) return
      setConfig(next)
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [])

  return {
    enabled: config.enabled,
    projectCommissionRate: config.enabled ? config.projectCommissionRate : null,
    loading,
  }
}

export default useBasePriceEnabled

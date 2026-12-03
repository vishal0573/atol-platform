import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { fetchPage } from '@/features/masters/api';
import type { Benchmark } from '@/features/quotes/api';

export type { Benchmark };

export const VEHICLE_SOURCES = ['OWN', 'OWNER', 'BROKER', 'BROKER_OWNER'] as const;
export type VehicleSource = (typeof VEHICLE_SOURCES)[number];

export interface RateHistoryRow {
  id: string;
  placedAt: string;
  ratePaise: number;
  qty: number;
  sourceVehicle: VehicleSource;
  isInternal: boolean;
  route: { id: string; origin: { name: string }; destination: { name: string } };
  vehicleType: { id: string; name: string };
  vendor: { id: string; firm: string } | null;
  placement: { id: string; number: string } | null;
}

export interface RateFilters {
  routeId?: string;
  vehicleTypeId?: string;
  sourceVehicle?: VehicleSource;
  includeInternal?: boolean;
}

export const rateKeys = {
  benchmark: (f: RateFilters) =>
    ['rates', 'benchmark', f.routeId, f.vehicleTypeId, !!f.includeInternal] as const,
  history: (f: RateFilters, extra: object) => ['rates', 'history', f, extra] as const,
};

export const useBenchmark = (f: RateFilters) =>
  useQuery({
    queryKey: rateKeys.benchmark(f),
    enabled: !!f.routeId && !!f.vehicleTypeId,
    queryFn: async () =>
      (
        await api.get<Benchmark>('/rates/benchmark', {
          params: {
            routeId: f.routeId,
            vehicleTypeId: f.vehicleTypeId,
            includeInternal: f.includeInternal || undefined,
          },
        })
      ).data,
  });

export const useRateHistory = (
  f: RateFilters,
  extra: { page: number; pageSize: number; from?: string },
  enabled = true,
) =>
  useQuery({
    queryKey: rateKeys.history(f, extra),
    enabled,
    placeholderData: keepPreviousData,
    queryFn: () =>
      fetchPage<RateHistoryRow>('/rates/history', {
        ...f,
        ...extra,
        includeInternal: f.includeInternal || undefined,
      }),
  });

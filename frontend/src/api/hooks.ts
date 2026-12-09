// TanStack Query hooks for every endpoint. Every change refreshes the data it can affect.
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { api } from "./client";
import type {
  ActivityInput,
  Contact,
  ContactDeleteImpact,
  ContactDetail,
  ContactInput,
  ContactRow,
  Dashboard,
  DashboardRange,
  Deal,
  DealDeleteImpact,
  DealDetail,
  DealInput,
  Organization,
  OrganizationDeleteImpact,
  OrganizationDetail,
  OrganizationInput,
  OrganizationRow,
  Pipeline,
  TimelineEntry,
  TimelinePage,
} from "./types";

export type RecordKind = "organization" | "contact" | "deal";

const PLURAL: Record<RecordKind, string> = {
  organization: "organizations",
  contact: "contacts",
  deal: "deals",
};

export const keys = {
  today: ["today"] as const,
  organizations: ["organizations"] as const,
  organization: (id: number) => ["organization", id] as const,
  contacts: ["contacts"] as const,
  contact: (id: number) => ["contact", id] as const,
  deals: ["deals"] as const,
  deal: (id: number) => ["deal", id] as const,
  timeline: (kind: RecordKind, id: number) => ["timeline", kind, id] as const,
  pipeline: ["pipeline"] as const,
  dashboard: (range: DashboardRange) => ["dashboard", range] as const,
  deleteImpact: (kind: RecordKind, id: number) => ["delete-impact", kind, id] as const,
};

/** Refreshes everything a change could affect. The pipeline is left alone while moves are saving. */
export function refreshAfterChange(
  queryClient: QueryClient,
  options: { includePipeline?: boolean; skip?: readonly (readonly unknown[])[] } = {},
) {
  const includePipeline = options.includePipeline ?? true;
  const skip = options.skip ?? [];
  return queryClient.invalidateQueries({
    predicate: (query) =>
      (includePipeline || query.queryKey[0] !== "pipeline") &&
      !skip.some((key) => key.every((part, i) => query.queryKey[i] === part)),
  });
}

/** The queries that belong to one record: after it's deleted they'd only answer 404. */
const recordKeys = (kind: RecordKind, id: number) => [
  [kind, id],
  keys.timeline(kind, id),
  keys.deleteImpact(kind, id),
];

// Reads

export function useToday() {
  return useQuery({
    queryKey: keys.today,
    queryFn: () => api.get<{ today: string }>("/api/today"),
    select: (data) => data.today,
    staleTime: 60_000,
  });
}

export function useOrganizations() {
  return useQuery({ queryKey: keys.organizations, queryFn: () => api.get<OrganizationRow[]>("/api/organizations") });
}

export function useOrganization(id: number) {
  return useQuery({
    queryKey: keys.organization(id),
    queryFn: () => api.get<OrganizationDetail>(`/api/organizations/${id}`),
    retry: false,
  });
}

export function useContacts() {
  return useQuery({ queryKey: keys.contacts, queryFn: () => api.get<ContactRow[]>("/api/contacts") });
}

export function useContact(id: number) {
  return useQuery({
    queryKey: keys.contact(id),
    queryFn: () => api.get<ContactDetail>(`/api/contacts/${id}`),
    retry: false,
  });
}

export function useDeals() {
  return useQuery({ queryKey: keys.deals, queryFn: () => api.get<Deal[]>("/api/deals") });
}

export function useDeal(id: number) {
  return useQuery({
    queryKey: keys.deal(id),
    queryFn: () => api.get<DealDetail>(`/api/deals/${id}`),
    retry: false,
  });
}

export function useTimeline(kind: RecordKind, id: number) {
  return useInfiniteQuery({
    queryKey: keys.timeline(kind, id),
    queryFn: ({ pageParam }) => api.get<TimelinePage>(`/api/${PLURAL[kind]}/${id}/timeline?offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.has_more ? last.offset + last.entries.length : undefined),
    retry: false,
  });
}

export function usePipeline() {
  return useQuery({ queryKey: keys.pipeline, queryFn: () => api.get<Pipeline>("/api/pipeline") });
}

export function useDashboard(range: DashboardRange) {
  return useQuery({
    queryKey: keys.dashboard(range),
    queryFn: () => api.get<Dashboard>(`/api/dashboard?range=${range}`),
    placeholderData: (previous) => previous,
  });
}

export function useDeleteImpact<T = OrganizationDeleteImpact | ContactDeleteImpact | DealDeleteImpact>(
  kind: RecordKind,
  id: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: keys.deleteImpact(kind, id),
    queryFn: () => api.get<T>(`/api/${PLURAL[kind]}/${id}/delete-impact`),
    enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

// Changes

/**
 * A change, then a refresh of everything it could affect. The refresh runs in the background, so the
 * caller's own onSuccess (a message, closing a form, leaving a deleted record's page) happens at once.
 */
function useChange<TInput, TResult>(
  fn: (input: TInput) => Promise<TResult>,
  skip?: (input: TInput) => readonly (readonly unknown[])[],
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_result, input) => {
      void refreshAfterChange(queryClient, { skip: skip?.(input) });
    },
  });
}

export const useCreateOrganization = () =>
  useChange((input: OrganizationInput) => api.post<Organization>("/api/organizations", input));
export const useUpdateOrganization = () =>
  useChange(({ id, ...input }: Partial<OrganizationInput> & { id: number }) =>
    api.patch<Organization>(`/api/organizations/${id}`, input),
  );
export const useDeleteOrganization = () => useChange(
    (id: number) => api.delete(`/api/organizations/${id}`),
    (id) => recordKeys("organization", id),
  );

export const useCreateContact = () => useChange((input: ContactInput) => api.post<Contact>("/api/contacts", input));
export const useUpdateContact = () =>
  useChange(({ id, ...input }: Partial<ContactInput> & { id: number }) =>
    api.patch<Contact>(`/api/contacts/${id}`, input),
  );
export const useDeleteContact = () => useChange(
    (id: number) => api.delete(`/api/contacts/${id}`),
    (id) => recordKeys("contact", id),
  );

export const useCreateDeal = () => useChange((input: DealInput) => api.post<DealDetail>("/api/deals", input));
export const useUpdateDeal = () =>
  useChange(({ id, ...input }: Partial<DealInput> & { id: number }) =>
    api.patch<DealDetail>(`/api/deals/${id}`, input),
  );
export const useDeleteDeal = () => useChange(
    (id: number) => api.delete(`/api/deals/${id}`),
    (id) => recordKeys("deal", id),
  );

export const useCreateActivity = () =>
  useChange((input: ActivityInput) => api.post<TimelineEntry>("/api/activities", input));
export const useUpdateActivity = () =>
  useChange(({ id, ...input }: Partial<ActivityInput> & { id: number }) =>
    api.patch<TimelineEntry>(`/api/activities/${id}`, input),
  );
export const useDeleteActivity = () => useChange((id: number) => api.delete(`/api/activities/${id}`));

/** Ticks a follow-up done or not done. */
export const useSetDone = () =>
  useChange(({ id, done }: { id: number; done: boolean }) =>
    api.patch<TimelineEntry>(`/api/activities/${id}`, { done }),
  );

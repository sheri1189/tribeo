import { QueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/Toast';
import { t } from '@/i18n';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, gcTime: 24 * 3_600_000, retry: 2, refetchOnReconnect: true, networkMode: 'offlineFirst' },
    mutations: { networkMode: 'offlineFirst', onError: () => toast.error(t('common.genericError')) },
  },
});

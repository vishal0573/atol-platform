import { Link } from 'react-router-dom';
import { StatusChip } from '@/components/StatusChip';
import { usePermission } from '@/hooks/usePermission';
import { useBlacklistCheck, type EntityType } from './api';

/**
 * Small "Blacklisted" badge for vendor, vehicle and driver screens (GET /blacklist/check). Renders nothing while loading,
 * on error or when the entity is clear, so a failed check never blocks the page. Links to the entry for blacklist.view.
 */
export function BlacklistBadge({
  entityType,
  entityId,
}: {
  entityType: EntityType;
  entityId: string | undefined;
}) {
  const canView = usePermission('blacklist.view');
  const check = useBlacklistCheck(entityType, entityId);
  if (!check.data?.blocked) return null;
  const chip = <StatusChip entity="vendor" status="blacklisted" variant="solid" />;
  return (
    <span data-testid="blacklist-badge">
      {canView && check.data.entryId ? (
        <Link to={`/blacklist?entry=${check.data.entryId}`}>{chip}</Link>
      ) : (
        chip
      )}
    </span>
  );
}

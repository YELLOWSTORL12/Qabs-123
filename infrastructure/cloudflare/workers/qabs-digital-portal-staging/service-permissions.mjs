export const SERVICE_REVIEW_PERMISSION='service_requests:review';
export const SERVICE_READ_ALL_PERMISSION='service_requests:read_all';
export async function hasServicePermission(db,workspaceId,userId,permission){
 if(!['service_requests:review','service_requests:read_all'].includes(permission))return false;
 return !!(await db.prepare('SELECT 1 FROM qs_team_permissions WHERE workspace_id=? AND user_id=? AND permission=?').bind(workspaceId,userId,permission).first());
}

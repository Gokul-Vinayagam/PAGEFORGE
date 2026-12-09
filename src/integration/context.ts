import { pageRestriction } from '../shared/site-policy';
import { downloadUrl } from '../downloads/input';
export function contextUrl(
  info: Pick<chrome.contextMenus.OnClickData, 'linkUrl' | 'srcUrl' | 'pageUrl'>,
  tabUrl: string | undefined,
  neverTouch: string[],
): string {
  const reason = pageRestriction(tabUrl ?? info.pageUrl, neverTouch);
  if (reason) throw new Error(reason);
  const url = downloadUrl(info.linkUrl ?? info.srcUrl).href;
  const targetReason = pageRestriction(url, neverTouch);
  if (targetReason) throw new Error(targetReason);
  return url;
}

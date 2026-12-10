// Original PageForge starter rules (MIT, same license as this project), not copied list snapshots.
export const bundled = {
  ads: `! PageForge advertising starter v1
||doubleclick.net^$third-party
||googlesyndication.com^$third-party
||googleadservices.com^$third-party
||adnxs.com^$third-party
||adsrvr.org^$third-party
||amazon-adsystem.com^$third-party
||taboola.com^$third-party
||outbrain.com^$third-party
||criteo.com^$third-party
||pubmatic.com^$third-party
||rubiconproject.com^$third-party
||openx.net^$third-party`,
  trackers: `! PageForge tracking/analytics/pixel starter v1
||google-analytics.com^$third-party
||analytics.google.com^$third-party
||segment.io^$third-party
||api.segment.io^$third-party
||mixpanel.com^$third-party
||hotjar.com^$third-party
||clarity.ms^$third-party
||scorecardresearch.com^$third-party
||quantserve.com^$third-party
||facebook.com/tr*$image,third-party
||linkedin.com/px/*$image,third-party`,
};
export const cosmeticStarter = `##.advertisement
##.ad-container
##[data-ad-slot]
##[aria-label="Advertisement"]
##[data-sponsored="true"]`;
export const annoyanceStarter = `##.newsletter-popup
##.promo-overlay
##.floating-ad`;
export const consentStarter = `##.cookie-consent-overlay
##[data-cookie-consent="overlay"]`;

// Greek names for the numbers the platforms return. Orbit never adds, averages
// or compares them: the key is the platform's own, the value is what it sent.

export const METRICS = {
  // Facebook
  followers_count: 'Ακόλουθοι', fan_count: 'Μου αρέσει της σελίδας',
  page_media_view: 'Προβολές', page_total_media_view_unique: 'Άτομα που είδαν περιεχόμενο',
  page_post_engagements: 'Αλληλεπιδράσεις', page_views_total: 'Επισκέψεις στη σελίδα', page_follows: 'Ακόλουθοι σελίδας',
  page_daily_follows_unique: 'Νέοι ακόλουθοι', page_video_views: 'Προβολές βίντεο',
  post_media_view: 'Προβολές', post_total_media_view_unique: 'Άτομα', reactions: 'Αντιδράσεις',
  // Instagram
  views: 'Προβολές', reach: 'Απήχηση', accounts_engaged: 'Λογαριασμοί με αλληλεπίδραση', total_interactions: 'Αλληλεπιδράσεις',
  likes: 'Μου αρέσει', comments: 'Σχόλια', shares: 'Κοινοποιήσεις', saves: 'Αποθηκεύσεις', saved: 'Αποθηκεύσεις',
  replies: 'Απαντήσεις', reposts: 'Αναδημοσιεύσεις', profile_links_taps: 'Πατήματα σε συνδέσμους προφίλ', follower_count: 'Ακόλουθοι',
  follows_count: 'Ακολουθεί', media_count: 'Αναρτήσεις', new_followers: 'Νέοι ακόλουθοι',
  // X
  following_count: 'Ακολουθεί', tweet_count: 'Αναρτήσεις', listed_count: 'Λίστες', like_count: 'Μου αρέσει',
  impression_count: 'Εμφανίσεις', reply_count: 'Απαντήσεις', retweet_count: 'Αναδημοσιεύσεις', quote_count: 'Παραθέσεις', bookmark_count: 'Σελιδοδείκτες',
  // TikTok
  likes_count: 'Μου αρέσει συνολικά', video_count: 'Βίντεο', view_count: 'Προβολές', comment_count: 'Σχόλια', share_count: 'Κοινοποιήσεις',
  // LinkedIn
  impressionCount: 'Εμφανίσεις', uniqueImpressionsCount: 'Μοναδικές εμφανίσεις', clickCount: 'Κλικ', likeCount: 'Αντιδράσεις',
  commentCount: 'Σχόλια', shareCount: 'Κοινοποιήσεις', engagement: 'Engagement', companyFollowers: 'Ακόλουθοι',
  // Google Analytics
  activeUsers: 'Ενεργοί χρήστες', newUsers: 'Νέοι χρήστες', sessions: 'Συνεδρίες', screenPageViews: 'Προβολές σελίδων',
  engagementRate: 'Ποσοστό αφοσίωσης', averageSessionDuration: 'Μέση διάρκεια συνεδρίας', eventCount: 'Συμβάντα', keyEvents: 'Βασικά συμβάντα',
  // Google Business Profile
  BUSINESS_IMPRESSIONS_MOBILE_SEARCH: 'Εμφανίσεις στην Αναζήτηση, κινητό', BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: 'Εμφανίσεις στην Αναζήτηση, υπολογιστής',
  BUSINESS_IMPRESSIONS_MOBILE_MAPS: 'Εμφανίσεις στους Χάρτες, κινητό', BUSINESS_IMPRESSIONS_DESKTOP_MAPS: 'Εμφανίσεις στους Χάρτες, υπολογιστής',
  CALL_CLICKS: 'Κλήσεις', WEBSITE_CLICKS: 'Κλικ στον ιστότοπο', BUSINESS_DIRECTION_REQUESTS: 'Αιτήματα οδηγιών',
};

export const metricName = (key) => METRICS[key] || key;

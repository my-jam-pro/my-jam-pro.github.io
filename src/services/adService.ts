import { collection, query, where, orderBy, getDocs, limit, doc, updateDoc, increment } from 'firebase/firestore';
import { db } from '../firebase';
import {
  CommercialTierLevel,
  canViewerSeeTargetedAd,
  tierKeyToLevel
} from '../utils/commercialTierHierarchy';

export interface Ad {
  id: string;
  title: string;
  imageUrl: string;
  link: string;
  active: boolean;
  segments: string[];
  trigger: 'first_entry' | 'logout' | 'scheduled';
  order: number;
  duration: number;
  storeId?: string;
  publisherTierLevel?: CommercialTierLevel;
  allowedAudienceTiers?: CommercialTierLevel[];
  visibilityScope?: 'b2b_lower_tiers' | 'linked_customers' | 'all_citizens';
  shareToAllCitizens?: boolean;
  stats: {
    views: number;
    clicks: number;
  };
}

class AdService {
  private seenAds: Set<string> = new Set(JSON.parse(localStorage.getItem('jam_seen_ads') || '[]'));

  async getRelevantAds(
    segment: string,
    trigger: string,
    viewerLevel?: CommercialTierLevel,
    linkedShopIds: string[] = []
  ): Promise<Ad[]> {
    try {
      const adsRef = collection(db, 'ads');
      const q = query(
        adsRef,
        where('active', '==', true),
        where('trigger', '==', trigger),
        orderBy('order', 'asc'),
        limit(50)
      );

      const snap = await getDocs(q);
      const ads = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Ad));
      const resolvedViewerLevel: CommercialTierLevel =
        viewerLevel !== undefined ? viewerLevel : tierKeyToLevel(segment);

      return ads.filter((ad) => {
        const segMatch = !Array.isArray(ad.segments) || ad.segments.length === 0 || ad.segments.includes(segment);
        if (!segMatch) return false;

        // If ad carries hierarchical metadata, enforce strict descending visibility
        if (typeof ad.publisherTierLevel === 'number' || Array.isArray(ad.allowedAudienceTiers)) {
          return canViewerSeeTargetedAd(ad, resolvedViewerLevel, undefined, linkedShopIds);
        }
        return true;
      });
    } catch (error) {
      console.error('Error fetching ads:', error);
      return [];
    }
  }

  async trackView(adId: string) {
    try {
      await updateDoc(doc(db, 'ads', adId), {
        'stats.views': increment(1)
      });
      this.seenAds.add(adId);
      localStorage.setItem('jam_seen_ads', JSON.stringify(Array.from(this.seenAds)));
    } catch (error) {
      console.error('Error tracking ad view:', error);
    }
  }

  async trackClick(adId: string) {
    try {
      await updateDoc(doc(db, 'ads', adId), {
        'stats.clicks': increment(1)
      });
    } catch (error) {
      console.error('Error tracking ad click:', error);
    }
  }

  hasSeen(adId: string): boolean {
    return this.seenAds.has(adId);
  }
}

export const adService = new AdService();

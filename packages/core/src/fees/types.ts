export type SplitStrategy = "EQUAL" | "PROPORTIONAL_TO_SUBTOTAL" | "HYBRID";

export interface ParticipantItems {
  participantId: string;
  items: readonly { itemId: string; category: string; quantity: number; unitPricePaise: number }[];
  rewardPoints?: number;
}

export interface FeeSchedule {
  deliveryBasePaise: number;
  distanceBandPaise: number;
  surgeBasisPoints: number;
  packagingByCategoryPaise: Readonly<Record<string, number>>;
  consolidatedPackagingDiscountBasisPoints: number;
  platformFeePaise: number;
  gstBasisPoints: number;
  discountPaise: number;
  pointsToPaise: number;
  rewardCapPercent: number;
  strategy: SplitStrategy;
}

export interface ParticipantFeeBreakdown {
  participantId: string;
  subtotalPaise: number;
  deliveryPaise: number;
  packagingPaise: number;
  platformPaise: number;
  taxPaise: number;
  discountPaise: number;
  rewardPaise: number;
  totalPaise: number;
  soloReferencePaise: number;
  savedPaise: number;
}

export interface FeeCalculation {
  subtotalPaise: number;
  deliveryPaise: number;
  packagingPaise: number;
  platformPaise: number;
  taxPaise: number;
  discountPaise: number;
  rewardPaise: number;
  totalPaise: number;
  participants: ParticipantFeeBreakdown[];
}

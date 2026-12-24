import React from 'react';
import { StyleSheet, Text } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Hero, MfgPage } from '@/components/manufacturer/newMfgUi';

const TOPICS: Array<[string, string]> = [
  ['How do I request stock?', 'Open Marketplace, choose a pickle, enter the packets you want (10 g to 1 kg, mixed sizes allowed) and tap Send stock request. Sending a request does not reserve stock.'],
  ['What do the statuses mean?', 'Pending: waiting for the manufacturer. Accepted: the manufacturer will review the stock. Revision requested: the manufacturer suggested another quantity. Approved: stock is reserved for you. On the way: dispatched. Fulfilled: you confirmed receipt. Rejected or Cancelled: closed.'],
  ['Can I cancel?', 'Yes, until the manufacturer starts preparing the order. Reserved stock goes straight back to the manufacturer.'],
  ['How do I confirm a delivery?', 'When a request shows On the way, open it and tap Confirm stock received. Enter the packets that really arrived. If fewer arrived, add a note; the manufacturer is told. Only then does stock appear in My Shop Stock.'],
  ['Where does the price come from?', 'The manufacturer sets the price per kg. Packet prices are calculated from that price and the packet weight; nothing is added.'],
  ['Who can see my data?', 'Only you and the manufacturer you ordered from can see a request. Other shops never can.'],
];
export default function ShopHelpScreen() {
  return (
    <MfgPage title="Help and Support" testID="shop-help-screen">
      <Hero kicker="SHOP OWNER" title="How it works" sub="For anything else, contact the manufacturer from your request, or the PicklePro support team." />
      {TOPICS.map(([q, a]) => (<Card key={q}><Text style={st.q}>{q}</Text><Text style={st.a}>{a}</Text></Card>))}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  q: { fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  a: { fontFamily: Fonts.sans, fontSize: 12.5, color: T.mutedText, lineHeight: 18 },
});

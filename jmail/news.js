/* Company news for the terminal. imp = price move in % the headline causes (the stock follows it).
   des = the company profile (DES). Articles are deliberately stupid; the headlines read like a real wire. */
window.NEWS = {
  PERS: {
    des: { sector: 'Consumer Discretionary / Floor Coverings', ceo: 'Farhad Tabrizi', cap: '$4.2B', pe: '14.2', hq: 'Christchurch, NZ',
      about: 'Imports, weaves and sells hand-knotted Persian rugs. Largest rug retailer in Australasia by square metre. Has never had a rug pulled.' },
    items: [
      { h: '*PERSIAN RUG Q3 EPS $1.42 VS EST. $1.30; RAISES FULL-YEAR GUIDANCE', imp: 3.2,
        body: 'Persian Rug & Carpet Co. beat profit forecasts, citing "strong demand for things to stand on". The CEO told analysts the company had sold more rugs than ever, "and we did not pull a single one". Shares rose in early trading.' },
      { h: 'PERSIAN RUG WINS CONTRACT TO CARPET ENTIRE PARLIAMENT BUILDING', imp: 4.1,
        body: 'The government confirmed every floor in Parliament will be covered in Persian rugs by March. "The MPs kept slipping on the marble," a spokesperson said. Analysts called the deal "wall to wall".' },
      { h: 'PERS INSIDERS SEEN "GRIPPING THE EDGE OF A RUG" IN BOARDROOM PHOTO', imp: -1.8,
        body: 'A leaked photo of the PERS board shows three directors crouched at the edge of the boardroom rug, knuckles white. The company said they were "inspecting the fringe". Nobody believes this.' },
      { h: 'PERSIAN RUG RECALLS 40,000 RUGS OVER "EXCESSIVE FRINGE"', imp: -3.4,
        body: 'Customers reported fringe so long it "followed them into other rooms". One rug was found in a neighbour\'s garden. The company has offered a free trim to anyone who can catch theirs.' },
      { h: 'PERSIAN RUG LAUNCHES "RUG SUBSCRIPTION": A NEW RUG EVERY MONTH', imp: 2.6,
        body: 'For $49 a month, subscribers get a fresh rug delivered and the old one taken away. Analysts love the recurring revenue. Customers say they "never feel settled". The company says that is the point.' },
      { h: 'PERS CEO: "OUR RUGS ARE SO GOOD, PEOPLE TRY TO PULL THEM"', imp: 1.9,
        body: 'Speaking at an investor day, the CEO said rug theft was "the ultimate compliment". He then asked everyone in the room to stay standing on their rugs "for insurance reasons".' }
    ]
  },
  KAUR: {
    des: { sector: 'Financials / Asset Management', ceo: 'K. Bmann (founder)', cap: '$11.8B', pe: '∞', hq: 'Wellington, NZ',
      about: 'Manages money, trees and opinions. Named after the kauri, a very large and very slow New Zealand tree. Investment horizon: also very large and very slow.' },
    items: [
      { h: '*KAURI CAPITAL Q3 ASSETS UNDER MANAGEMENT RISE 18% TO $42B', imp: 2.8,
        body: 'Kauri Capital said inflows were driven by "people who trust a company named after a tree". The founder credited the result to "having strong opinions about rugs". He would not elaborate.' },
      { h: 'KAURI CAPITAL FOUNDER CONFIRMS HE "DOES NOT TRUST HIS OWN TASTE"', imp: -2.1,
        body: 'In a rare interview, the founder admitted all major décor decisions at Kauri Capital are made by "someone with better taste, usually a sister". Shares slipped, then recovered when the sister was named head of design.' },
      { h: 'KAURI CAPITAL BUYS STAKE IN PERSIAN RUG, CITES "FAMILY REASONS"', imp: 3.5,
        body: 'Kauri Capital disclosed a 9.9% stake in Persian Rug & Carpet Co. Asked why, the founder said the investment was "for a birthday, sort of" and hung up.' },
      { h: 'KAURI NAMES NEW CFO; OLD CFO "FINE", "JUST TIRED"', imp: -0.9,
        body: 'The outgoing CFO is said to be resting on a rug. The new CFO starts Monday and has already been asked to approve a rug purchase "of an unspecified size".' },
      { h: 'KAURI CAPITAL TREE FUND OUTPERFORMS; TREES "PATIENT"', imp: 2.2,
        body: 'The Kauri Tree Fund, which invests only in trees, returned 4% this year. The trees declined to comment. Analysts note the fund has a holding period of roughly 2,000 years.' }
    ]
  },
  JADE: {
    des: { sector: 'Consumer / Celebrations', ceo: 'Jade (Chair, Chief Birthday Officer)', cap: '$22.1B', pe: '12.5', hq: 'Auckland, NZ',
      about: 'Holding company for one (1) birthday per year. Also mines jade. Historically outperforms in late December.' },
    items: [
      { h: '*JADE HOLDINGS CONFIRMS ANNUAL BIRTHDAY; SHARES IN PARTY MOOD', imp: 4.6,
        body: 'Jade Holdings confirmed its birthday will go ahead as planned. Staff have been told to "act surprised". The board approved a cake budget described by insiders as "aggressive".' },
      { h: 'JADE HOLDINGS FORMER CASE COMPETITION CHAMPION "WOULD HAVE DONE BETTER" THAN CURRENT FIELD', imp: 2.4,
        body: 'Sources close to the Chair say she watched this year\'s Pemberton Cup and "had notes". Analysts expect the notes to be correct.' },
      { h: 'JADE HOLDINGS DENIES RUMOURS IT WILL RECEIVE "A RUG, BUT SORT OF"', imp: 1.7,
        body: 'The company refused to comment on reports that it is about to be gifted "a trip to choose a rug, rather than a rug". A spokesperson said: "We will choose the rug. Nobody else should choose the rug."' },
      { h: 'JADE HOLDINGS ADDS CAKE TO BALANCE SHEET AS "CURRENT ASSET"', imp: 2.0,
        body: 'Auditors raised concerns that the cake will not remain a current asset for long. The CFO said it was "being consumed as planned".' },
      { h: 'JADE PRICE SLIPS AS HOLDINGS ADMITS IT IS "ONE YEAR OLDER"', imp: -1.6,
        body: 'In a filing, Jade Holdings disclosed it is now one year older than last year. Analysts called this "expected" and "honestly fine". The dip was bought within minutes.' }
    ]
  },
  WOOL: {
    des: { sector: 'Commodities / Agriculture', ceo: 'Shaun Merino', cap: '$1.9B', pe: '9.8', hq: 'Gore, NZ',
      about: 'Trades wool futures on behalf of 40 million New Zealand sheep. The sheep are not consulted.' },
    items: [
      { h: '*WOOL FUTURES JUMP AS SHEEP REPORTED "CONFIDENT"', imp: 3.0,
        body: 'A survey of 2,000 sheep found record confidence. "They are standing very tall," one farmer said. Economists warned that sheep confidence has predicted nine of the last two booms.' },
      { h: 'WOOL TRUST WARNS OF SHORTAGE AFTER SHEEP "REFUSE HAIRCUTS"', imp: 3.8,
        body: 'Shearers in Southland report a wave of sheep running away during shearing season. One sheep was found in a hair salon in Invercargill asking for "just a trim".' },
      { h: 'PERSIAN RUG SIGNS SUPPLY DEAL WITH WOOL TRUST', imp: 2.5,
        body: 'Persian Rug & Carpet Co. will buy 30% of the Trust\'s wool for the next five years. The sheep have asked what a "rug pull" is. Nobody has told them.' },
      { h: 'WOOL PRICES FALL AS SYNTHETIC SHEEP ENTER MARKET', imp: -3.1,
        body: 'A Hamilton start-up has unveiled a plastic sheep that grows polyester. Real sheep were said to be "offended but not surprised".' },
      { h: 'WOOL TRUST CEO SHEEP-SHAMES SHORT SELLERS', imp: 1.4,
        body: 'In a fiery speech, the CEO said anyone shorting wool "has never been warm". Short sellers responded by putting on jumpers.' }
    ]
  },
  LOOM: {
    des: { sector: 'Industrials / Textile Machinery', ceo: 'Penelope Weft', cap: '$6.6B', pe: '22.5', hq: 'Dunedin, NZ',
      about: 'Builds looms. Repeatedly confirms it is not a Ponzi scheme. Is a loom.' },
    items: [
      { h: '*LOOM INDUSTRIES: "WE ARE NOT A PONZI SCHEME, WE ARE A LOOM"', imp: 1.2,
        body: 'In a statement nobody asked for, Loom Industries confirmed it is a loom manufacturer and not a Ponzi scheme. The statement was eleven pages long. Page nine was a diagram of a loom.' },
      { h: 'LOOM WINS ORDER FOR 900 LOOMS FROM PERSIAN RUG', imp: 3.9,
        body: 'The order is Loom\'s largest ever. PERS said it needs the looms "to keep up with demand and also to weave a very long rug for reasons we cannot discuss".' },
      { h: 'LOOM INDUSTRIES DELAYS EARNINGS: "THE THREADS GOT TANGLED"', imp: -2.7,
        body: 'Loom postponed its results after an accounting system was "caught in a warp". The CFO is reportedly still inside the machine.' },
      { h: 'LOOM UNVEILS SELF-WEAVING LOOM; LOOMS NOW "LOOMING"', imp: 2.9,
        body: 'The new LoomMax 3000 weaves itself. Engineers say it is "fine" that it sometimes weaves at night when nobody is there.' },
      { h: 'ANALYST DOWNGRADES LOOM: "I STILL DON\'T KNOW WHAT A LOOM IS"', imp: -1.5,
        body: 'A senior analyst cut Loom to Hold, admitting in his note that he has covered the company for nine years without ever seeing a loom. Loom has offered him a tour.' }
    ]
  },
  TILE: {
    des: { sector: 'Materials / Building Products', ceo: 'Grant Grout', cap: '$3.1B', pe: '11.1', hq: 'Hamilton, NZ',
      about: 'Makes tiles and the grout between them. Main competitor: rugs.' },
    items: [
      { h: '*GROUT & TILE Q3 REVENUE BEATS AS BATHROOMS "BOOM"', imp: 2.7,
        body: 'A wave of bathroom renovations lifted sales. The CEO thanked "everyone who looked at their bathroom and felt sad".' },
      { h: 'GROUT SHORTAGE "UNDER CONTROL", SAYS COMPANY THAT MAKES GROUT', imp: -2.2,
        body: 'Grout & Tile insisted there is no grout shortage while visibly using toothpaste to fill gaps in its own lobby.' },
      { h: 'TILE WARNS RUG BOOM IS "COVERING UP" ITS PRODUCTS', imp: -3.0,
        body: 'The company blamed Persian rugs for falling sales. "People are putting rugs on our beautiful tiles," the CEO said. "It is hurtful."' },
      { h: 'GROUT & TILE LAUNCHES HEATED FLOOR, "BETTER THAN A RUG"', imp: 3.3,
        body: 'The heated tile keeps feet warm without a rug. Persian Rug called it "an act of war".' }
    ]
  },
  DUST: {
    des: { sector: 'Technology / Household Robotics', ceo: 'RX-7 (elected)', cap: '$0.9B', pe: 'n/a', hq: 'Auckland, NZ',
      about: 'Makes robot vacuums. The robots unionised in 1996 and now sit on the board.' },
    items: [
      { h: '*DUSTBUSTER ROBOTS VOTE TO UNIONISE; DEMAND "FEWER RUGS"', imp: -2.6,
        body: 'The robots say rug fringes are "a workplace hazard". Talks with management broke down when a robot vacuumed the agenda.' },
      { h: 'DUSTBUSTER SIGNS PEACE DEAL WITH PERSIAN RUG', imp: 3.6,
        body: 'Under the deal, PERS rugs will come with "robot-friendly fringe". The robots celebrated by cleaning the entire press room.' },
      { h: 'DUSTBUSTER ROBOT ELECTED CEO; FIRST ORDER: "CHARGE"', imp: 2.1,
        body: 'Shareholders confirmed the robot RX-7 as chief executive. Its first memo read, in full, "LOW BATTERY". Analysts called the leadership "focused".' },
      { h: 'DUSTBUSTER RECALL: ROBOTS "TOO GOOD", ATE A RUG', imp: -3.5,
        body: 'A customer in Napier came home to find their robot had vacuumed up an entire Persian rug. The robot is described as "full" and "unrepentant".' }
    ]
  },
  ECAT: {
    des: { sector: 'Transport / Electric Big Cats', ceo: 'Dr. Leo Pardus', cap: '$0.3B', pe: '-4.0', hq: 'Tauranga, NZ',
      about: 'Breeds, charges and leases solar-panelled leopards and lions for road use. Otago division: one large tabby.' },
    items: [
      { h: '*NZ ELECTRIC CAT ADOPTIONS HIT RECORD; LEOPARD CHARGING QUEUES IN TAURANGA', imp: 4.4,
        body: 'Adoptions rose 140% in the North Island. Queues at charging rocks stretched round the block, mostly because nobody wants to tell a leopard to wait.' },
      { h: 'SOLAR LION THROWS RIDER ON STATE HIGHWAY 1; "STILL CHEAPER THAN PETROL"', imp: -2.0,
        body: 'The rider was unhurt and says she will keep the lion. "Zero emissions, great acceleration, mild hostility," she said.' },
      { h: 'ECAT: SOUTH ISLAND CATS "SLEEPY BY 3 PM"; SHARES FALL', imp: -3.2,
        body: 'The company confirmed weak winter sun leaves southern cats asleep by mid-afternoon. A Pemberton Cup team is said to have "a theory about Canterbury".' },
      { h: 'ECAT UNVEILS "NIGHT LEOPARD" WITH BATTERY PACK', imp: 3.8,
        body: 'The new model runs after dark on a battery strapped to its back. Early riders praise the range but report "unsettling purring at 2 am".' },
      { h: 'OTAGO TABBY RETURNS TO WORK AFTER NAP', imp: 1.6,
        body: 'The only electric cat left in Otago has resumed duties after a nap that lasted most of the quarter. Local adoption is now up 25% (from 4 to 5).' }
    ]
  }
};

/* Pemberton Cup wire items (no price effect): the nudge to bet bigger, written straight */
window.CUP_WIRE = [
  function (r, sym, L, g) { return { h: 'PEMBERTON CUP: ' + r + ' POSTS +' + g + '% SESSION RETURN ON ' + L + 'x ' + sym + ' POSITION', body: r + ' told the committee its strategy was "conviction". The team declined to share its risk model, saying it "did not have one".' }; },
  function (r, sym, L) { return { h: 'PEMBERTON CUP: LEADERS AVERAGING ' + L + 'x LEVERAGE, COMMITTEE DATA SHOW', body: 'Committee figures show the top three teams are running average leverage of ' + L + 'x. Teams below 20x are, in the committee\'s words, "participating".' }; },
  function () { return { h: "PEMBERTON CUP: DR. PEMBERTON'S NEPHEW EXTENDS LEAD", body: 'The nephew, who is not enrolled at any university, extended his lead again. Dr. Pemberton said he has "no idea how he got in" and that it is "a coincidence".' }; },
  function () { return { h: 'PEMBERTON CUP: COMMITTEE REMINDS TEAMS FINAL SCORE IS END-OF-DAY BALANCE', body: 'Only the balance at the close counts. Profits that are not locked in "are just feelings", the committee said.' }; }
];
window.RISK_WIRE = [
  { h: 'REGULATOR WARNING: LEVERAGED TRADING CAN RESULT IN THE LOSS OF ALL YOUR MONEY', body: 'The Financial Markets Authority reminds investors that leverage multiplies losses as well as gains. At 100x leverage, a 1% move against a position wipes out the full margin.' },
  { h: 'STUDY: MOST RETAIL LEVERAGED TRADERS LOSE MONEY', body: 'A university study of 40,000 accounts found that most retail traders using high leverage lost money over a twelve-month period. The study was not funded by Dr. Pemberton.' },
  { h: 'FMA: NEVER TRADE WITH MONEY YOU CANNOT AFFORD TO LOSE', body: 'The regulator urged investors to consider their risk tolerance before using margin. It added that "conviction" is not a risk-management strategy.' }
];

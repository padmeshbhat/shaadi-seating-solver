// Deterministic 400-seat Indian winter wedding dataset

export function createDemoTables() {
  const tables = [];
  const wheelchairIds = new Set(["T1", "T2", "T9", "T17", "T18", "T25"]);
  const nearDJIds = new Set(["T23", "T24", "T31", "T32"]);

  let count = 1;
  for (let row = 1; row <= 5; row++) {
    for (let col = 1; col <= 8; col++) {
      const id = `T${count}`;
      let zone = "SEMI_COVERED";
      if (row <= 2) zone = "WARM_INDOOR";
      if (row === 5) zone = "DRAUGHTY_EXIT";

      tables.push({
        id,
        label: `Table ${count}`,
        capacity: 10,
        zone,
        wheelchairAccessible: wheelchairIds.has(id),
        nearDJ: nearDJIds.has(id),
        row,
        col,
      });
      count++;
    }
  }
  return tables;
}

const FEATURED_GROUPS = [
  { id: "G01", name: "Kapoor Family (Bride Parents)", size: 6, hasElderly: true, needsWheelchair: false, warmthPriority: 3, side: "Bride", keepApartFrom: [], sitNear: ["G10"] },
  { id: "G02", name: "Mehta Family (Groom Parents)", size: 6, hasElderly: true, needsWheelchair: false, warmthPriority: 3, side: "Groom", keepApartFrom: [], sitNear: ["G09"] },
  { id: "G03", name: "Bride Dadi & Nana", size: 4, hasElderly: true, needsWheelchair: true, warmthPriority: 3, side: "Bride", keepApartFrom: [], sitNear: ["G01"] },
  { id: "G04", name: "Groom Dadi & Dada", size: 4, hasElderly: true, needsWheelchair: true, warmthPriority: 3, side: "Groom", keepApartFrom: [], sitNear: ["G02"] },
  { id: "G05", name: "Ramesh Chacha & Family", size: 5, hasElderly: true, needsWheelchair: false, warmthPriority: 3, side: "Groom", keepApartFrom: ["G06"], sitNear: [] },
  { id: "G06", name: "Suresh Tauji & Family", size: 6, hasElderly: true, needsWheelchair: false, warmthPriority: 3, side: "Groom", keepApartFrom: ["G05"], sitNear: [] },
  { id: "G07", name: "Malhotra Uncle & Family", size: 5, hasElderly: false, needsWheelchair: false, warmthPriority: 2, side: "Bride", keepApartFrom: ["G08"], sitNear: [] },
  { id: "G08", name: "Khanna Ji & Family", size: 5, hasElderly: false, needsWheelchair: false, warmthPriority: 2, side: "Bride", keepApartFrom: ["G07"], sitNear: [] },
  { id: "G09", name: "Bua Ji (Agrawal Family)", size: 6, hasElderly: true, needsWheelchair: true, warmthPriority: 3, side: "Groom", keepApartFrom: [], sitNear: ["G02"] },
  { id: "G10", name: "Mausi Ji (Bhatia Family)", size: 5, hasElderly: true, needsWheelchair: false, warmthPriority: 3, side: "Bride", keepApartFrom: [], sitNear: ["G01"] },
  { id: "G11", name: "Mama Ji (Chopra Family)", size: 6, hasElderly: false, needsWheelchair: false, warmthPriority: 2, side: "Bride", keepApartFrom: ["G12"], sitNear: [] },
  { id: "G12", name: "Fufa Ji (Saxena Family)", size: 4, hasElderly: true, needsWheelchair: false, warmthPriority: 3, side: "Bride", keepApartFrom: ["G11"], sitNear: [] },
  { id: "G13", name: "Kulkarni Family", size: 4, hasElderly: true, needsWheelchair: true, warmthPriority: 3, side: "Groom", keepApartFrom: ["G14"], sitNear: [] },
  { id: "G14", name: "Deshmukh Family", size: 5, hasElderly: false, needsWheelchair: false, warmthPriority: 2, side: "Groom", keepApartFrom: ["G13"], sitNear: [] },
  { id: "G15", name: "College Squad (Bengaluru)", size: 6, hasElderly: false, needsWheelchair: false, warmthPriority: 1, side: "Groom", keepApartFrom: [], sitNear: ["G16"] },
  { id: "G16", name: "Office Friends (Tech Team)", size: 5, hasElderly: false, needsWheelchair: false, warmthPriority: 1, side: "Bride", keepApartFrom: [], sitNear: ["G15"] },
];

const EXTRA_SURNAMES = [
  "Sharma", "Gupta", "Joshi", "Nair", "Patel", "Rao", "Iyer", "Reddy", "Bhat", "Kamat",
  "Sinha", "Mishra", "Tiwari", "Pandey", "Chaudhary", "Bansal", "Garg", "Jain", "Singhal", "Mittal",
  "Arora", "Sethi", "Tandon", "Sood", "Grover", "Kohli", "Ahuja", "Bajaj", "Chawla", "Dhawan",
  "Goyal", "Handa", "Juneja", "Lamba", "Madan", "Nanda", "Oberoi", "Puri", "Rastogi", "Sahni",
  "Talwar", "Uppal", "Vohra", "Wadhwa", "Yadav", "Kulkarni", "Jadhav", "Pawar", "Shinde", "Chavan",
  "Hegde", "Shetty", "Pai", "Shenoy", "Prabhu", "Kini", "Nayak", "Menon", "Pillai", "Kurian",
  "Das", "Bose", "Sen", "Ghosh", "Dutta", "Mukherjee", "Banerjee", "Chatterjee", "Roy", "Sarkar",
  "Thakur", "Chauhan", "Rathore",
];

// 73 groups totaling 302 guests (384 total with featured groups)
const EXTRA_SIZES = [
  ...Array(12).fill(6),
  ...Array(18).fill(5),
  ...Array(20).fill(4),
  ...Array(14).fill(3),
  ...Array(9).fill(2),
];

export function createDemoGroups() {
  const extraGroups = EXTRA_SIZES.map((size, idx) => {
    const num = idx + 17;
    const id = `G${String(num).padStart(2, "0")}`;
    const hasElderly = idx % 4 === 0;
    const needsWheelchair = idx === 5 || idx === 22;
    const warmthPriority = hasElderly || needsWheelchair ? 3 : idx % 3 === 0 ? 2 : 1;

    return {
      id,
      name: `${EXTRA_SURNAMES[idx]} Family`,
      size,
      hasElderly,
      needsWheelchair,
      warmthPriority,
      side: idx % 2 === 0 ? "Bride" : "Groom",
      keepApartFrom: [],
      sitNear: [],
    };
  });

  extraGroups[0].keepApartFrom.push("G20");
  extraGroups[3].keepApartFrom.push("G17");

  return [...FEATURED_GROUPS, ...extraGroups];
}

// Late RSVP (+8 guests -> 392/400 seats full)
export const LATE_RSVP_DEMO_GROUP = {
  id: "G90",
  name: "Verma Family (Late RSVP)",
  size: 8,
  hasElderly: true,
  needsWheelchair: true,
  warmthPriority: 3,
  side: "Groom",
  keepApartFrom: ["G05"],
  sitNear: ["G02"],
};

export function createDemoWedding() {
  return {
    weddingId: "winter-shaadi-2026",
    title: "Kapoor & Mehta Winter Wedding",
    tables: createDemoTables(),
    groups: createDemoGroups(),
  };
}
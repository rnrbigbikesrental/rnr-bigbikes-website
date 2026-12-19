/* RNR BIGBIKES RENTAL — fleet data
   rates: array of daily rate tiers by km allowance. Empty array = "Price on inquiry".
   ext: extension charges — km = ₱ per km over the allowance, hr = ₱ per extra hour.
   bookedUntil: "YYYY-MM-DD" = shown as fully booked up to and including that day.
   Specs are typical published manufacturer figures and may vary by model year/trim.
   Replace `photo:null` with "assets/bikes/<file>.jpg" once you add your own photos. */

const BIKES = [
  {
    id:"z1000", brand:"Kawasaki", name:"Z1000", ccNum:1043, ccLabel:"1043cc",
    type:"Naked", klass:"1000cc+", photo:"assets/bikes/z1000.jpg",
    displacement:"1,043 cc", engine:"Liquid-cooled inline-4, DOHC, 16-valve",
    power:"≈ 142 hp @ 10,000 rpm", torque:"≈ 111 Nm @ 7,300 rpm",
    transmission:"6-speed manual", seat:"815 mm", weight:"≈ 221 kg (wet)", fuel:"17 L",
    rates:[{label:"150 km / day", price:"3,849"},{label:"250 km / day", price:"4,549"}], ext:{km:30, hr:200},
    blurb:"Kawasaki's aggressive Sugomi-styled liter-class streetfighter — raw inline-four punch with a menacing stance."
  },
  {
    id:"zx6r", brand:"Kawasaki", name:"Ninja ZX-6R", ccNum:636, ccLabel:"636cc",
    type:"Sport", klass:"600-700cc", photo:"assets/bikes/zx6r.jpg",
    displacement:"636 cc", engine:"Liquid-cooled inline-4, DOHC, 16-valve",
    power:"≈ 130 hp @ 13,000 rpm", torque:"≈ 70 Nm @ 11,000 rpm",
    transmission:"6-speed manual w/ quickshifter", seat:"830 mm", weight:"≈ 196 kg (wet)", fuel:"17 L",
    rates:[{label:"150 km / day", price:"3,849"},{label:"250 km / day", price:"4,549"}], ext:{km:30, hr:200},
    blurb:"Track-bred 636 supersport with class-leading midrange — equally at home on the canyon and the circuit."
  },
  {
    id:"zx4rr", brand:"Kawasaki", name:"Ninja ZX-4RR", ccNum:399, ccLabel:"399cc",
    type:"Sport", klass:"400-500cc", photo:"assets/bikes/zx4rr.jpg",
    displacement:"399 cc", engine:"Liquid-cooled inline-4, DOHC, 16-valve",
    power:"≈ 77 hp @ 14,500 rpm (80 hp w/ Ram Air)", torque:"≈ 39 Nm @ 13,000 rpm",
    transmission:"6-speed manual w/ quickshifter", seat:"800 mm", weight:"≈ 189 kg (wet)", fuel:"15 L",
    rates:[{label:"150 km / day", price:"3,899"},{label:"250 km / day", price:"4,899"}], ext:{km:20, hr:150}, bookedUntil:"2027-01-30",
    blurb:"A rare breed — a screaming 399cc inline-FOUR that revs to ~16,000 rpm. Supersport thrills in a lightweight 400 package."
  },
  {
    id:"z650", brand:"Kawasaki", name:"Z650", ccNum:649, ccLabel:"649cc",
    type:"Naked", klass:"600-700cc", photo:"assets/bikes/z650.jpg",
    displacement:"649 cc", engine:"Liquid-cooled parallel-twin, DOHC, 8-valve",
    power:"≈ 68 hp @ 8,000 rpm", torque:"≈ 64 Nm @ 6,700 rpm",
    transmission:"6-speed manual", seat:"790 mm", weight:"≈ 187 kg (wet)", fuel:"15 L",
    rates:[{label:"Unlimited km", price:"2,999"}], ext:{km:40, hr:250}, bookedUntil:"2027-01-30",
    blurb:"Light, flickable middleweight naked — friendly low seat and torquey twin make it a favorite all-rounder."
  },
  {
    id:"ninja400-krt", brand:"Kawasaki", name:"Ninja 400 (Black/Green KRT)", ccNum:399, ccLabel:"399cc",
    type:"Sport", klass:"400-500cc", photo:"assets/bikes/ninja400-krt.jpg",
    displacement:"399 cc", engine:"Liquid-cooled parallel-twin, DOHC, 8-valve",
    power:"≈ 45 hp @ 10,000 rpm", torque:"≈ 38 Nm @ 8,000 rpm",
    transmission:"6-speed manual", seat:"785 mm", weight:"≈ 168 kg (wet)", fuel:"14 L",
    rates:[{label:"150 km / day", price:"2,799"},{label:"250 km / day", price:"3,299"}], ext:{km:15, hr:100},
    blurb:"Full-fairing entry sport in black & green Kawasaki Racing Team livery — easy to ride, genuinely quick, beginner-friendly."
  },
  {
    id:"ninja400-gold", brand:"Kawasaki", name:"Ninja 400 (Black/Gold)", ccNum:399, ccLabel:"399cc",
    type:"Sport", klass:"400-500cc", photo:"assets/bikes/ninja400-gold.jpg",
    displacement:"399 cc", engine:"Liquid-cooled parallel-twin, DOHC, 8-valve",
    power:"≈ 45 hp @ 10,000 rpm", torque:"≈ 38 Nm @ 8,000 rpm",
    transmission:"6-speed manual", seat:"785 mm", weight:"≈ 168 kg (wet)", fuel:"14 L",
    rates:[{label:"150 km / day", price:"2,980"},{label:"250 km / day", price:"3,480"}], ext:{km:20, hr:150},
    blurb:"The approachable Ninja 400 in a sharp black & gold scheme — sporty looks with easy, confidence-building manners."
  },
  {
    id:"eliminator450", brand:"Kawasaki", name:"Eliminator 450", ccNum:451, ccLabel:"451cc",
    type:"Cruiser", klass:"400-500cc", photo:"assets/bikes/eliminator450.jpg",
    displacement:"451 cc", engine:"Liquid-cooled parallel-twin, DOHC, 8-valve",
    power:"≈ 45 hp @ 9,000 rpm", torque:"≈ 43 Nm @ 6,000 rpm",
    transmission:"6-speed manual, assist & slipper clutch", seat:"735 mm", weight:"≈ 176 kg (wet)", fuel:"12.9 L",
    rates:[{label:"Unlimited km", price:"3,999"}], ext:{km:20, hr:150}, bookedUntil:"2027-01-30",
    blurb:"Light, low sport-cruiser with a Ninja-derived twin — super-low 735mm seat and easy handling make it a joy to ride."
  },
  {
    id:"versys1000", brand:"Kawasaki", name:"Versys 1000 SE", ccNum:1043, ccLabel:"1043cc",
    type:"Adventure", klass:"1000cc+", photo:"assets/bikes/versys1000.jpg",
    displacement:"1,043 cc", engine:"Liquid-cooled inline-4, DOHC, 16-valve",
    power:"≈ 118 hp @ 9,000 rpm", torque:"≈ 102 Nm @ 7,500 rpm",
    transmission:"6-speed manual", seat:"840 mm", weight:"≈ 257 kg (wet)", fuel:"21 L",
    rates:[{label:"150 km / day", price:"3,849"},{label:"250 km / day", price:"4,549"}], ext:{km:30, hr:200},
    blurb:"Comfortable liter-class adventure-tourer — smooth inline-four power and long-haul ergonomics for big rides."
  },
  {
    id:"cbr650r", brand:"Honda", name:"CBR650R", ccNum:649, ccLabel:"649cc",
    type:"Sport", klass:"600-700cc", photo:"assets/bikes/cbr650r.jpg",
    displacement:"649 cc", engine:"Liquid-cooled inline-4, DOHC, 16-valve",
    power:"≈ 94 hp @ 12,000 rpm", torque:"≈ 63 Nm @ 9,500 rpm",
    transmission:"6-speed manual", seat:"810 mm", weight:"≈ 208 kg (wet)", fuel:"15.4 L",
    rates:[{label:"150 km / day", price:"3,849"},{label:"250 km / day", price:"4,549"}], ext:{km:30, hr:200},
    blurb:"Screaming inline-four with sportbike looks and road-friendly comfort — that signature four-cylinder howl."
  },
  {
    id:"cb400", brand:"Honda", name:"CB400 Super Four (Revo)", ccNum:399, ccLabel:"399cc",
    type:"Naked", klass:"400-500cc", photo:"assets/bikes/cb400.jpg",
    displacement:"399 cc", engine:"Liquid-cooled inline-4, DOHC w/ HYPER VTEC",
    power:"≈ 56 hp @ 11,000 rpm", torque:"≈ 39 Nm @ 9,500 rpm",
    transmission:"6-speed manual", seat:"755 mm", weight:"≈ 199 kg (wet)", fuel:"18 L",
    rates:[{label:"150 km / day", price:"2,980"},{label:"250 km / day", price:"3,480"}], ext:{km:20, hr:150},
    blurb:"The legendary VTEC inline-four naked — buttery smooth, iconic exhaust note, beloved by Filipino riders for decades."
  },
  {
    id:"xciting-vs400", brand:"Kymco", name:"Xciting VS400 (Grey/Orange)", ccNum:400, ccLabel:"400cc",
    type:"Scooter", klass:"400-500cc", photo:"assets/bikes/xciting-vs400.jpg",
    displacement:"399 cc", engine:"Liquid-cooled single-cylinder, 4-valve",
    power:"≈ 33.5 hp", torque:"≈ 37.5 Nm",
    transmission:"CVT automatic (twist-and-go)", seat:"805 mm", weight:"≈ 195 kg", fuel:"12.5 L",
    rates:[{label:"150 km / day", price:"2,980"},{label:"250 km / day", price:"3,480"}], ext:{km:20, hr:150},
    blurb:"Sporty maxi-scooter with ABS and traction control — twist-and-go comfort with real big-bike presence for city and touring."
  },
  {
    id:"cb1300", brand:"Honda", name:"CB1300 Super Four", ccNum:1284, ccLabel:"1284cc",
    type:"Naked", klass:"1000cc+", photo:"assets/bikes/cb1300.jpg",
    displacement:"1,284 cc", engine:"Liquid-cooled inline-4, DOHC, 16-valve",
    power:"≈ 113 hp @ 7,750 rpm", torque:"≈ 117 Nm @ 6,250 rpm",
    transmission:"5-speed manual", seat:"780 mm", weight:"≈ 267 kg (wet)", fuel:"21 L",
    rates:[], ext:{km:40, hr:250}, bookedUntil:"2027-01-30",
    blurb:"Big-bore muscle roadster — effortless torque and a planted, premium feel from one of Honda's biggest nakeds."
  },
  {
    id:"venturi500", brand:"Bristol", name:"Venturi 500", ccNum:471, ccLabel:"471cc",
    type:"Adventure", klass:"400-500cc", photo:"assets/bikes/venturi500.jpg",
    displacement:"471 cc", engine:"Liquid-cooled parallel-twin, DOHC",
    power:"≈ 47 hp @ 8,500 rpm", torque:"≈ 43 Nm @ 6,500 rpm",
    transmission:"6-speed manual", seat:"820 mm", weight:"178 kg (kerb)", fuel:"21 L",
    rates:[{label:"150 km / day", price:"2,799"},{label:"250 km / day", price:"3,299"}], ext:{km:15, hr:100},
    blurb:"Philippine-assembled middleweight adventure tourer — KYB inverted forks, ABS, and a 21L tank for real distance."
  },
  {
    id:"trk502x", brand:"Benelli", name:"TRK 502X", ccNum:500, ccLabel:"500cc",
    type:"Adventure", klass:"400-500cc", photo:"assets/bikes/trk502x.jpg",
    displacement:"499.6 cc", engine:"Liquid-cooled parallel-twin, DOHC, 8-valve",
    power:"≈ 47 hp @ 8,500 rpm", torque:"≈ 46 Nm @ 6,000 rpm",
    transmission:"6-speed manual", seat:"≈ 840 mm", weight:"≈ 235 kg (wet)", fuel:"20 L",
    rates:[{label:"Unlimited km", price:"3,499"}], ext:{km:20, hr:150}, bookedUntil:"2027-01-30",
    blurb:"Adventure-biased TRK with a 19-inch front wheel and taller stance — built for light trails and long-distance touring."
  },
  {
    id:"450srs", brand:"CFMoto", name:"450SR-S", ccNum:449, ccLabel:"449cc",
    type:"Sport", klass:"400-500cc", photo:"assets/bikes/450srs.jpg",
    displacement:"449 cc", engine:"Liquid-cooled parallel-twin, DOHC, 8-valve",
    power:"≈ 46–50 hp @ 9,250–9,500 rpm", torque:"≈ 40 Nm @ 7,750 rpm",
    transmission:"6-speed manual w/ quickshifter", seat:"795 mm", weight:"≈ 179 kg (wet)", fuel:"14 L",
    rates:[{label:"150 km / day", price:"2,799"},{label:"250 km / day", price:"3,299"}], ext:{km:15, hr:100},
    blurb:"Exotic-looking lightweight sport — winglets, USD forks, radial brakes and a curved TFT, well above its class."
  },
  {
    id:"r1250gs", brand:"BMW", name:"R1250 GS Adventure (GSA)", ccNum:1254, ccLabel:"1254cc",
    type:"Adventure", klass:"1000cc+", photo:"assets/bikes/r1250gs.jpg",
    displacement:"1,254 cc", engine:"Boxer-twin w/ ShiftCam, DOHC",
    power:"≈ 136 hp @ 7,750 rpm", torque:"≈ 143 Nm @ 6,250 rpm",
    transmission:"6-speed manual", seat:"890 mm", weight:"≈ 268 kg (wet)", fuel:"30 L",
    rates:[{label:"150 km / day", price:"6,980"},{label:"250 km / day", price:"7,980"}], ext:{km:40, hr:250},
    blurb:"The ultimate long-distance adventure machine — ShiftCam boxer power, a 30L tank and the full GS Adventure legend underneath you."
  },
  {
    id:"rninet", brand:"BMW", name:"R nineT (R9T 1200)", ccNum:1170, ccLabel:"1170cc",
    type:"Naked", klass:"1000cc+", photo:"assets/bikes/rninet.jpg",
    displacement:"1,170 cc", engine:"Air/oil-cooled boxer-twin, DOHC",
    power:"≈ 109 hp @ 7,250 rpm", torque:"≈ 116 Nm @ 6,000 rpm",
    transmission:"6-speed manual", seat:"805 mm", weight:"≈ 222 kg (wet)", fuel:"17 L",
    rates:[{label:"150 km / day", price:"5,980"},{label:"250 km / day", price:"6,980"}], ext:{km:40, hr:250},
    blurb:"Heritage boxer roadster — premium machined details and that unmistakable BMW air-cooled character."
  },
  {
    id:"burgman400", brand:"Suzuki", name:"Burgman 400", ccNum:400, ccLabel:"400cc",
    type:"Scooter", klass:"400-500cc", photo:"assets/bikes/burgman400.jpg",
    displacement:"400 cc", engine:"Liquid-cooled single-cylinder, DOHC",
    power:"≈ 31 hp @ 6,300 rpm", torque:"≈ 38 Nm @ 4,800 rpm",
    transmission:"CVT automatic (twist-and-go)", seat:"755 mm", weight:"≈ 218 kg (wet)", fuel:"13.5 L",
    rates:[{label:"150 km / day", price:"2,999"},{label:"250 km / day", price:"3,500"}], ext:{km:20, hr:150}, bookedUntil:"2027-01-30",
    blurb:"Big-bike comfort with no clutch — a smooth, spacious maxi-scooter perfect for relaxed touring and city miles."
  },
];

/* "Fully booked until Jan 30" for bikes with bookedUntil in the future, else "" */
function rnrBookedNote(b) {
  if (!b || !b.bookedUntil) return "";
  var t = new Date(b.bookedUntil + "T23:59:59+08:00");
  if (isNaN(t) || t < new Date()) return "";
  return "Fully booked until " + t.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Asia/Manila" });
}

/* Price estimate. hours = rental length; routeKm = round-trip estimate (0 if unknown).
   Each full 24 hours = 1 day (minimum 1 day); leftover hours are charged per extra hour.
   Picks the km package that's cheapest for the route. Mirrors estimate_() in the booking script. */
/* Riding gear (helmet or riding jacket), ₱ per item per day — keep in step with gearRate_() in the booking script.
   1 day 500 · 2 days 450 · 3 days 400 · 4–7 days 350 · 8+ days 300. Gloves: price on request (not in the estimate). */
function rnrGearRate(days) { return days >= 8 ? 300 : days >= 4 ? 350 : [500, 450, 400][Math.max(1, days) - 1]; }
/* Security deposit by engine size (paid at pick-up, refunded on return). pp = with a valid PH passport (local citizens). */
function rnrDeposit(b) {
  if (!b || !b.ccNum) return null;
  return b.ccNum >= 550 ? { std: 15000, pp: 10000 } : { std: 10000, pp: 5000 };
}
function rnrNum(x) { return Number(String(x || "").replace(/[^0-9.]/g, "")) || 0; }
function rnrEstimate(b, hours, routeKm, helmets, jackets) {
  if (!b || !b.rates || !b.rates.length || !(hours > 0)) return null;
  var days = Math.max(1, Math.floor(hours / 24)), extraH = hours < 24 ? 0 : Math.ceil(hours - days * 24 - 1e-9);
  var ext = b.ext || { km: 0, hr: 0 }, km = Math.max(0, Math.round(Number(routeKm) || 0)), best = null;
  b.rates.forEach(function (r) {
    var limit = /unlimited/i.test(r.label) ? Infinity : rnrNum(r.label), price = rnrNum(r.price);
    var over = limit === Infinity ? 0 : Math.max(0, km - limit * days);
    var cost = price * days + over * ext.km;
    if (!best || cost < best.cost || (cost === best.cost && price < best.price)) best = { label: r.label, price: price, over: over, cost: cost };
  });
  var h = Math.max(0, Math.round(Number(helmets) || 0)), j = Math.max(0, Math.round(Number(jackets) || 0));
  var gRate = rnrGearRate(days), gearFee = (h + j) * gRate * days;
  var extFee = extraH * ext.hr, kmFee = best.over * ext.km;
  return { days: days, extraH: extraH, pkg: best.label, dayRate: best.price, rental: best.price * days,
           kmOver: best.over, kmRate: ext.km, kmFee: kmFee, hrRate: ext.hr, extFee: extFee,
           helmets: h, jackets: j, gearRate: gRate, gearFee: gearFee,
           total: best.price * days + kmFee + extFee + gearFee };
}

if (typeof module !== "undefined") { module.exports = BIKES; }

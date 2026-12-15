
// ============================================================
//  HALLOWED BLADEWORK: the radio link (only on cartridges 5 and 6)
//   Needs the micro:bit radio. In MakeCode Arcade: Extensions > radio.
//   Each console listens on radio group 40 + the room picked in the
//   menu (1-9), so several pairs can fight in the same classroom.
// ============================================================
namespace FistLink {
    radio.setTransmitPower(7)
    radio.setGroup(41)
    Clash.netSend = function (b: Buffer) { radio.sendBuffer(b) }
    Clash.netRoom = function (r: number) { radio.setGroup(40 + r) }
    radio.onReceivedBuffer(function (b: Buffer) { Clash.netIn(b) })
}

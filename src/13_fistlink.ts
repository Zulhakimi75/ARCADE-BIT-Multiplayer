namespace FistLink {
    radio.setTransmitPower(7)
    radio.setGroup(41)
    Clash.netSend = function (b: Buffer) { radio.sendBuffer(b) }
    Clash.netRoom = function (r: number) { radio.setGroup(40 + r) }
    radio.onReceivedBuffer(function (b: Buffer) { Clash.netIn(b) })
}

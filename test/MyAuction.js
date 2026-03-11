const { expect } = require("chai");
const { ethers } = require("hardhat");
const Product = require("../ignition/modules/product.json");

describe("MyAuction", function () {
  let MyAuction; // contract factory
  let auction; // contract proxy object
  let owner; // contract owner
  let bidders; // bidding participants
  const sampleBidAmount = [1,1.2, 1.5, 1.9, 2.1]; // sample bid amounts
  const sampleBidAmountsWei = sampleBidAmount.map(amount => ethers.parseEther(amount.toString())); // (Wei)

  beforeEach(async () => {
    MyAuction = await ethers.getContractFactory("MyAuction"); // create contract factory
    // create contract proxy object (all contructor's arguments must be used)
    auction = await MyAuction.deploy(Product.Brand, Product.serialNumber, Product.Duration);
    // get All dummy accounts from the Hardhat ethereum simulator
    [owner, ...bidders] = await ethers.getSigners();
  });

  it("should return the information of the product", async () => {
    const [returnedBrand, returnedSerialNumber] = await auction.getProductInfo();
    expect(returnedBrand).to.equal(Product.Brand);
    expect(returnedSerialNumber).to.equal(Product.serialNumber);
  });

  // test of bid function
  it("should make a bid", async () => {
    // simulate bidding sequence from predefined amounts
    for (let i = 0; i < sampleBidAmountsWei.length; i++) {
      const ct = await auction.connect(bidders[i]);
      const tx = await ct.bid({value: sampleBidAmountsWei[i]});
      const receipt = await tx.wait();

      expect(receipt.status).to.equal(1);
      const hBidAmount = await ct.highestBid();
      expect(hBidAmount).to.equal(sampleBidAmountsWei[i]);

      const bidAmount = await auction.getMyBid(bidders[i]);
      expect(bidAmount).to.equal(sampleBidAmountsWei[i]);
    }
  });

  const delay = sec=> new Promise(resolve => setTimeout(resolve, sec * 1000)); // delay for "sec" seconds.
  const AS = {"STARTED": 0, "ENDED": 1, "CANCELLED": 2};

  // test of end auction function
  it("should end the auction", async () => {
    for (let i = 0; i < sampleBidAmountsWei.length; i++) {
      const ct = await auction.connect(bidders[i]);
      const tx = await ct.bid({value: sampleBidAmountsWei[i]});
      const receipt = await tx.wait();
    }
    const ct = await auction.connect(owner);
    const state1 = await ct.STATE();
    expect(state1).to.equal(AS.STARTED);
    const tx = await ct.endAuction();
    await tx.wait(); // wait for transaction to be mined (stored on blockchain)
    const state2 = await ct.STATE();
    expect(state2).to.equal(AS.ENDED);
  });

  // test of cancel auction function
  it("should cancel the auction", async () => {
    for (let i = 0; i < sampleBidAmountsWei.length; i++) {
      const ct = await auction.connect(bidders[i]);
      const tx = await ct.bid({value: sampleBidAmountsWei[i]});
      const receipt = await tx.wait();
    }
    const ct = await auction.connect(owner);
    const state1 = await ct.STATE();
    expect(state1).to.equal(AS.STARTED);
    const tx = await ct.cancelAuction();
    await tx.wait(); // wait for transaction to be mined (stored on blockchain)
    const state2 = await ct.STATE();
    expect(state2).to.equal(AS.CANCELLED);
  });

  // test of withdraw function
  it("should make withdrawals after auction has be ended", async () => {
    for (let i = 0; i < sampleBidAmountsWei.length; i++) {
      const ct = await auction.connect(bidders[i]);
      const tx = await ct.bid({value: sampleBidAmountsWei[i]});
      const receipt = await tx.wait();
    }
    let _ct = await auction.connect(owner);
    const state1 = await _ct.STATE();
    expect(state1).to.equal(AS.STARTED);
    const tx = await _ct.endAuction();
    await tx.wait(); // wait for transaction to be mined (stored on blockchain)
    const state2 = await _ct.STATE();
    expect(state2).to.equal(AS.ENDED);

    const heighestBidder = await _ct.highestBidder();
    for (let i = 0; i < sampleBidAmountsWei.length; i++) {
      if(bidders[i].address != heighestBidder) {
        const ct = await auction.connect(bidders[i]);
        await expect(ct.withdraw()).to.changeEtherBalance(bidders[i], sampleBidAmountsWei[i]);
      } else {
        const ct = await auction.connect(bidders[i]);
        await expect(ct.withdraw()).to.be.revertedWith("You can not make a withdraw");
      }
    }
    _ct = await auction.connect(owner);
    const highestBid = await _ct.highestBid();
    await expect(_ct.withdraw()).to.changeEtherBalance(owner, highestBid);

  });

   //test of make withdraw function after auction cancel
    it("should make withdrawals after auction has been cancelled", async () => {

        for (let i = 0; i < sampleBidAmountsWei.length; i++) {
            const ct = await auction.connect(bidders[i]);
            const tx = await ct.bid({ value: sampleBidAmountsWei[i] });
            await tx.wait();
        }

        const ct = await auction.connect(owner);
        await ct.cancelAuction();

        const highestBidder = await auction.highestBidder();

        for (let i = 0; i < sampleBidAmountsWei.length; i++) {

            // check whether the current bidder is the highest bidder or not
            const bidder = await auction.connect(bidders[i]);

            if (bidders[i].address == highestBidder) {

                await expect(() =>
                    bidder.withdraw()
                ).to.changeEtherBalance(
                    bidders[i],
                    sampleBidAmountsWei[i]
                ); //ผู้ชนะสามารถถอนเงินได้เมื่อ auction ถูกยกเลิก

            } else {

                await expect(() =>
                    bidder.withdraw()
                ).to.changeEtherBalance(
                    bidders[i],
                    sampleBidAmountsWei[i]
                ); //ผู้ที่ไม่ชนะสามารถถอนเงินได้เมื่อ auction ถูกยกเลิก

            }
        }
    });
});

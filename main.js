#!/usr/bin/env node
/**
 * Yahoo Finance Tool
 *
 * Instructions:
 *   Yahoo Finance data retrieval tool for comprehensive stock analysis:
 *    - Get quote, financials, news, and market research
 *    - Analyze competitors and historical data
 *    - Save results to files with --save option
 *
 * Usage:
 *   node main.js --symbol LWAY --type quote
 *   node main.js --symbol AAPL --type news --limit 5
 *   node main.js --symbol GOOGL --type historical --period 6mo --interval 1d
 *   node main.js --symbol LWAY --type analysis --save lway_analysis.json
 *
 * Setup:
 *   npm init -y
 *   npm install yahoo-finance2 commander
 */

const yahooFinance = require('yahoo-finance2').default;
const fs = require('fs');
const { Command } = require('commander');
const program = new Command();

program
  .requiredOption('--symbol <symbol>', 'Stock symbol (e.g., LWAY)')
  .requiredOption('--type <type>', 'Type of data: quote|financials|news|market-research|competitors|analysis|historical|earnings|insider|recommendations')
  .option('--limit <limit>', 'Limit for results', '10')
  .option('--period <period>', 'Historical period (1d, 5d, 1mo, 3mo, 6mo, 1y, 2y, 5y, 10y, ytd, max)', '1y')
  .option('--interval <interval>', 'Historical interval (1m, 2m, 5m, 15m, 30m, 60m, 90m, 1h, 1d, 5d, 1wk, 1mo, 3mo)', '1d')
  .option('--save <file>', 'Save to file')
  .parse();

const options = program.opts();

async function getQuote(symbol) {
  try {
    const quote = await yahooFinance.quote(symbol);
    return {
      symbol: symbol,
      companyName: quote.shortName || quote.longName || symbol,
      currentPrice: quote.regularMarketPrice,
      marketCap: quote.marketCap,
      peRatio: quote.trailingPE,
      sector: quote.sector,
      industry: quote.industry,
      employees: quote.fullTimeEmployees,
      summary: quote.longBusinessSummary
    };
  } catch (error) {
    return { error: error.message, symbol };
  }
}

async function getFinancials(symbol) {
  try {
    const summary = await yahooFinance.quoteSummary(symbol, {
      modules: ['financialData', 'defaultKeyStatistics', 'summaryProfile']
    });

    return {
      symbol: symbol,
      revenue: summary.financialData?.totalRevenue,
      grossProfit: summary.financialData?.grossProfits,
      netIncome: summary.financialData?.netIncomeToCommon,
      totalAssets: summary.financialData?.totalAssets,
      totalDebt: summary.financialData?.totalDebt,
      shareholderEquity: summary.financialData?.totalStockholderEquity,
      grossMargin: summary.financialData?.grossMargins,
      operatingMargin: summary.financialData?.operatingMargins,
      profitMargin: summary.financialData?.profitMargins,
      returnOnEquity: summary.financialData?.returnOnEquity,
      currentRatio: summary.financialData?.currentRatio
    };
  } catch (error) {
    return { error: error.message, symbol };
  }
}

async function getNews(symbol, limit) {
  try {
    const search = await yahooFinance.search(symbol, {
      newsCount: parseInt(limit),
      quotesCount: 0
    });

    const processedNews = (search.news || []).map(article => ({
      title: article.title || '',
      publisher: article.publisher || '',
      publishTime: article.providerPublishTime ? new Date(article.providerPublishTime * 1000).toISOString() : null,
      link: article.link || '',
      summary: article.summary || ''
    }));

    return { symbol, news: processedNews };
  } catch (error) {
    return { error: error.message, symbol };
  }
}

async function getMarketResearch(symbol) {
  try {
    const [quote, summary] = await Promise.all([
      yahooFinance.quote(symbol),
      yahooFinance.quoteSummary(symbol, {
        modules: ['summaryProfile', 'financialData', 'defaultKeyStatistics']
      })
    ]);

    return {
      symbol: symbol,
      companyProfile: {
        name: quote.shortName || quote.longName || symbol,
        sector: quote.sector,
        industry: quote.industry,
        employees: quote.fullTimeEmployees,
        website: summary.summaryProfile?.website,
        summary: summary.summaryProfile?.longBusinessSummary || ''
      },
      marketMetrics: {
        marketCap: quote.marketCap,
        enterpriseValue: summary.defaultKeyStatistics?.enterpriseValue,
        peRatio: quote.trailingPE,
        forwardPE: quote.forwardPE,
        priceToSales: summary.defaultKeyStatistics?.priceToSalesTrailing12Months,
        priceToBook: quote.priceToBook
      },
      technicalData: {
        currentPrice: quote.regularMarketPrice,
        fiftyTwoWeekHigh: quote.fiftyTwoWeekHigh,
        fiftyTwoWeekLow: quote.fiftyTwoWeekLow,
        averageVolume: quote.averageVolume,
        beta: summary.defaultKeyStatistics?.beta
      }
    };
  } catch (error) {
    return { error: error.message, symbol };
  }
}

async function getCompetitors(symbol) {
  try {
    // Get competitor recommendations using the same method as the dashboard
    const recommendations = await yahooFinance.recommendationsBySymbol(symbol);

    // Get detailed competitor data
    const competitorData = [];

    if (recommendations.recommendedSymbols && recommendations.recommendedSymbols.length > 0) {
      // Limit to top 8 competitors to avoid API rate limits
      const topCompetitors = recommendations.recommendedSymbols.slice(0, 8);

      for (const competitor of topCompetitors) {
        try {
          const [quote, summary] = await Promise.all([
            yahooFinance.quote(competitor.symbol),
            yahooFinance.quoteSummary(competitor.symbol, {
              modules: ['summaryProfile', 'financialData', 'defaultKeyStatistics']
            }).catch(() => null) // Some companies might not have all data
          ]);

          competitorData.push({
            symbol: competitor.symbol,
            score: competitor.score,
            companyName: quote.shortName || quote.longName || competitor.symbol,
            sector: quote.sector || 'Unknown',
            industry: quote.industry || 'Unknown',
            marketCap: quote.marketCap,
            price: quote.regularMarketPrice,
            change: quote.regularMarketChange,
            changePercent: quote.regularMarketChangePercent,
            volume: quote.regularMarketVolume,
            peRatio: quote.trailingPE,
            eps: quote.trailingEps || 0,
            dividend: quote.dividendRate || 0,
            employees: quote.fullTimeEmployees || 0,
            website: summary?.summaryProfile?.website || '',
            businessSummary: summary?.summaryProfile?.longBusinessSummary || '',
            revenue: summary?.financialData?.totalRevenue || 0,
            grossMargin: summary?.financialData?.grossMargins || 0,
            operatingMargin: summary?.financialData?.operatingMargins || 0,
            profitMargin: summary?.financialData?.profitMargins || 0,
            roe: summary?.financialData?.returnOnEquity || 0,
            roa: summary?.financialData?.returnOnAssets || 0,
            debtToEquity: summary?.financialData?.debtToEquity || 0,
            currentRatio: summary?.financialData?.currentRatio || 0,
            beta: summary?.defaultKeyStatistics?.beta || 0,
            fiftyTwoWeekHigh: quote.fiftyTwoWeekHigh,
            fiftyTwoWeekLow: quote.fiftyTwoWeekLow
          });
        } catch (error) {
          console.warn(`Failed to fetch data for competitor ${competitor.symbol}:`, error);
          // Add basic data even if detailed fetch fails
          competitorData.push({
            symbol: competitor.symbol,
            score: competitor.score,
            companyName: competitor.symbol,
            error: 'Failed to fetch detailed data'
          });
        }
      }
    }

    // Also search for similar dairy/food companies as industry peers
    let industryPeers = [];
    try {
      const search = await yahooFinance.search('dairy food beverage', {
        quotesCount: 8,
        newsCount: 0
      });

      if (search.quotes && search.quotes.length > 0) {
        industryPeers = search.quotes
          .filter(q => q.symbol !== symbol && q.sector && q.industry)
          .slice(0, 5)
          .map(q => ({
            symbol: q.symbol || '',
            companyName: q.shortName || q.longName || '',
            sector: q.sector || '',
            industry: q.industry || '',
            marketCap: q.marketCap || 0,
            isPeer: true
          }));
      }
    } catch (error) {
      console.warn('Failed to fetch industry peers:', error);
    }

    // Get company info for the main symbol
    const quote = await yahooFinance.quote(symbol);

    // Calculate industry averages
    const validMarketCaps = competitorData.filter(c => c.marketCap && !c.error).map(c => c.marketCap);
    const validPERatios = competitorData.filter(c => c.peRatio && c.peRatio > 0 && !c.error).map(c => c.peRatio);

    return {
      symbol: symbol,
      companyInfo: {
        name: quote.shortName || quote.longName || symbol,
        sector: quote.sector,
        industry: quote.industry,
        marketCap: quote.marketCap,
        currentPrice: quote.regularMarketPrice,
        peRatio: quote.trailingPE
      },
      directCompetitors: competitorData,
      industryPeers: industryPeers,
      industryAnalysis: {
        averageMarketCap: validMarketCaps.length > 0
          ? validMarketCaps.reduce((sum, cap) => sum + cap, 0) / validMarketCaps.length
          : null,
        averagePERatio: validPERatios.length > 0
          ? validPERatios.reduce((sum, pe) => sum + pe, 0) / validPERatios.length
          : null,
        competitorCount: competitorData.length,
        medianMarketCap: validMarketCaps.length > 0
          ? validMarketCaps.sort((a, b) => a - b)[Math.floor(validMarketCaps.length / 2)]
          : null,
        totalCompetitors: competitorData.length,
        analysisDate: new Date().toISOString()
      },
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    return { error: error.message, symbol };
  }
}

async function getHistoricalData(symbol, period = '1y', interval = '1d') {
  try {
    const historical = await yahooFinance.historical(symbol, {
      period1: getPeriodStartDate(period),
      period2: new Date(),
      interval: interval
    });

    const processedData = historical.map(data => ({
      date: data.date.toISOString().split('T')[0],
      open: data.open,
      high: data.high,
      low: data.low,
      close: data.close,
      volume: data.volume,
      adjClose: data.adjClose
    }));

    return {
      symbol: symbol,
      period: period,
      interval: interval,
      dataPoints: processedData.length,
      data: processedData,
      summary: {
        startPrice: processedData[0]?.open || null,
        endPrice: processedData[processedData.length - 1]?.close || null,
        totalReturn: processedData.length > 1
          ? ((processedData[processedData.length - 1]?.close / processedData[0]?.open - 1) * 100).toFixed(2) + '%'
          : null,
        highestPrice: Math.max(...processedData.map(d => d.high)),
        lowestPrice: Math.min(...processedData.map(d => d.low))
      }
    };
  } catch (error) {
    return { error: error.message, symbol };
  }
}

async function getEarnings(symbol) {
  try {
    const summary = await yahooFinance.quoteSummary(symbol, {
      modules: ['earnings', 'earningsHistory', 'earningsTrend']
    });

    return {
      symbol: symbol,
      currentQuarter: summary.earnings?.earningsChart || null,
      earningsHistory: summary.earningsHistory?.history || [],
      earningsTrend: summary.earningsTrend?.trend || [],
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    return { error: error.message, symbol };
  }
}

async function getInsiderTransactions(symbol) {
  try {
    const summary = await yahooFinance.quoteSummary(symbol, {
      modules: ['insiderTransactions', 'insiderHolders', 'institutionOwnership']
    });

    return {
      symbol: symbol,
      insiderTransactions: summary.insiderTransactions?.transactions || [],
      insiderHolders: summary.insiderHolders?.holders || [],
      institutionalOwnership: summary.institutionOwnership?.ownershipList || [],
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    return { error: error.message, symbol };
  }
}

async function getRecommendations(symbol) {
  try {
    const summary = await yahooFinance.quoteSummary(symbol, {
      modules: ['recommendationTrend', 'upgradeDowngradeHistory']
    });

    return {
      symbol: symbol,
      recommendationTrend: summary.recommendationTrend?.trend || [],
      upgradeDowngradeHistory: summary.upgradeDowngradeHistory?.history || [],
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    return { error: error.message, symbol };
  }
}

function getPeriodStartDate(period) {
  const now = new Date();
  const periodMap = {
    '1d': new Date(now.getTime() - 24 * 60 * 60 * 1000),
    '5d': new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
    '1mo': new Date(now.setMonth(now.getMonth() - 1)),
    '3mo': new Date(now.setMonth(now.getMonth() - 3)),
    '6mo': new Date(now.setMonth(now.getMonth() - 6)),
    '1y': new Date(now.setFullYear(now.getFullYear() - 1)),
    '2y': new Date(now.setFullYear(now.getFullYear() - 2)),
    '5y': new Date(now.setFullYear(now.getFullYear() - 5)),
    '10y': new Date(now.setFullYear(now.getFullYear() - 10)),
    'ytd': new Date(now.getFullYear(), 0, 1),
    'max': new Date('1970-01-01')
  };
  return periodMap[period] || periodMap['1y'];
}

async function comprehensiveAnalysis(symbol) {
  try {
    const [quote, financials, marketResearch, news, competitors] = await Promise.all([
      getQuote(symbol),
      getFinancials(symbol),
      getMarketResearch(symbol),
      getNews(symbol, 5),
      getCompetitors(symbol)
    ]);

    return {
      symbol: symbol,
      analysisType: 'comprehensive',
      quote,
      financials,
      marketResearch,
      competitors,
      recentNews: news,
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    return { error: error.message, symbol };
  }
}

async function main() {
  let result;

  try {
    // Suppress notices if method exists
    if (typeof yahooFinance.suppressNotices === 'function') {
      yahooFinance.suppressNotices(['yahooSurvey']);
    }

    switch (options.type) {
      case 'quote':
        result = await getQuote(options.symbol);
        break;
      case 'financials':
        result = await getFinancials(options.symbol);
        break;
      case 'news':
        result = await getNews(options.symbol, options.limit);
        break;
      case 'market-research':
        result = await getMarketResearch(options.symbol);
        break;
      case 'competitors':
        result = await getCompetitors(options.symbol);
        break;
      case 'historical':
        result = await getHistoricalData(options.symbol, options.period, options.interval);
        break;
      case 'earnings':
        result = await getEarnings(options.symbol);
        break;
      case 'insider':
        result = await getInsiderTransactions(options.symbol);
        break;
      case 'recommendations':
        result = await getRecommendations(options.symbol);
        break;
      case 'analysis':
        result = await comprehensiveAnalysis(options.symbol);
        break;
      default:
        result = { error: 'Invalid type specified. Valid types: quote, financials, news, market-research, competitors, historical, earnings, insider, recommendations, analysis' };
    }
  } catch (error) {
    result = { error: error.message };
  }

  if (options.save) {
    fs.writeFileSync(options.save, JSON.stringify(result, null, 2));
  }

  console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
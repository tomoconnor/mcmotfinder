// Copyright (c) 2026 Tom O'Connor <tom@twinhelix.org>
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

package main

import (
	"encoding/csv"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"sort"
	"strconv"
	"strings"
)

type Station struct {
	SiteNumber  string         `json:"site_number"`
	TradingName string         `json:"trading_name"`
	Address1    string         `json:"address1"`
	Address2    string         `json:"address2"`
	Address3    string         `json:"address3"`
	Town        string         `json:"town"`
	Postcode    string         `json:"postcode"`
	Phone       string         `json:"phone"`
	Classes     map[string]int `json:"classes"`

	// pre-computed lowercase fields for fast search
	searchBlob  string
	postcodeKey string // outward (e.g. "S17") + first char of inward
}

var classCols = []string{"1", "2", "3", "4", "5", "7"}

func loadCSV(path string) ([]Station, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()

	r := csv.NewReader(f)
	r.FieldsPerRecord = -1

	header, err := r.Read()
	if err != nil {
		return nil, fmt.Errorf("read header: %w", err)
	}

	idx := make(map[string]int, len(header))
	for i, h := range header {
		idx[strings.TrimSpace(h)] = i
	}

	get := func(row []string, key string) string {
		i, ok := idx[key]
		if !ok || i >= len(row) {
			return ""
		}
		return strings.TrimSpace(row[i])
	}

	var stations []Station
	for {
		row, err := r.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, err
		}

		s := Station{
			SiteNumber:  get(row, "Site_Number"),
			TradingName: get(row, "Trading_Name"),
			Address1:    get(row, "Address1"),
			Address2:    get(row, "Address2"),
			Address3:    get(row, "Address3"),
			Town:        get(row, "Town"),
			Postcode:    get(row, "Postcode"),
			Phone:       get(row, "Phone"),
			Classes:     make(map[string]int, len(classCols)),
		}
		for _, c := range classCols {
			v := get(row, "Class_"+c)
			n, _ := strconv.Atoi(v)
			s.Classes[c] = n
		}
		s.searchBlob = strings.ToLower(strings.Join([]string{
			s.SiteNumber, s.TradingName, s.Address1, s.Address2, s.Address3,
			s.Town, s.Postcode,
		}, " "))
		s.postcodeKey = postcodeKey(s.Postcode)
		stations = append(stations, s)
	}
	return stations, nil
}

// postcodeKey returns a normalized prefix for postcode matching.
// "S17 4QW" -> "s174", "BS16 3LJ" -> "bs163". Lets users search by
// outward code alone ("S17") or refined sector ("S17 4").
func postcodeKey(pc string) string {
	pc = strings.ToLower(strings.ReplaceAll(pc, " ", ""))
	return pc
}

type api struct {
	stations []Station
	towns    []string
}

func newAPI(stations []Station) *api {
	townSet := map[string]struct{}{}
	for _, s := range stations {
		if s.Town != "" {
			townSet[s.Town] = struct{}{}
		}
	}
	towns := make([]string, 0, len(townSet))
	for t := range townSet {
		towns = append(towns, t)
	}
	sort.Strings(towns)
	return &api{stations: stations, towns: towns}
}

func (a *api) handleMeta(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"total":   len(a.stations),
		"towns":   a.towns,
		"classes": classCols,
	})
}

func (a *api) handleCentres(w http.ResponseWriter, r *http.Request) {
	q := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("q")))
	town := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("town")))
	postcode := postcodeKey(r.URL.Query().Get("postcode"))
	classFilter := r.URL.Query()["class"]
	matchAll := r.URL.Query().Get("match") == "all"

	limit := min(atoiDefault(r.URL.Query().Get("limit"), 50), 500)
	offset := atoiDefault(r.URL.Query().Get("offset"), 0)

	results := make([]*Station, 0, 128)
	for i := range a.stations {
		s := &a.stations[i]

		if q != "" && !strings.Contains(s.searchBlob, q) {
			continue
		}
		if town != "" && !strings.EqualFold(s.Town, town) {
			continue
		}
		if postcode != "" && !strings.HasPrefix(s.postcodeKey, postcode) {
			continue
		}
		if len(classFilter) > 0 {
			if matchAll {
				ok := true
				for _, c := range classFilter {
					if s.Classes[c] <= 0 {
						ok = false
						break
					}
				}
				if !ok {
					continue
				}
			} else {
				any := false
				for _, c := range classFilter {
					if s.Classes[c] > 0 {
						any = true
						break
					}
				}
				if !any {
					continue
				}
			}
		}
		results = append(results, s)
	}

	total := len(results)
	offset = min(offset, total)
	end := min(offset+limit, total)
	page := results[offset:end]

	writeJSON(w, http.StatusOK, map[string]any{
		"total":   total,
		"offset":  offset,
		"limit":   limit,
		"results": page,
	})
}

func atoiDefault(s string, def int) int {
	if s == "" {
		return def
	}
	n, err := strconv.Atoi(s)
	if err != nil {
		return def
	}
	return n
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func main() {
	addr := flag.String("addr", ":8080", "listen address")
	csvPath := flag.String("csv", "../active-mot-stations.csv", "path to MOT stations CSV")
	frontend := flag.String("frontend", "../frontend", "path to static frontend directory")
	flag.Parse()

	log.Printf("loading %s ...", *csvPath)
	stations, err := loadCSV(*csvPath)
	if err != nil {
		log.Fatalf("load csv: %v", err)
	}
	log.Printf("loaded %d stations", len(stations))

	a := newAPI(stations)

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/meta", a.handleMeta)
	mux.HandleFunc("GET /api/centres", a.handleCentres)

	if info, err := os.Stat(*frontend); err == nil && info.IsDir() {
		mux.Handle("/", http.FileServer(http.Dir(*frontend)))
		log.Printf("serving frontend from %s", *frontend)
	} else {
		log.Printf("frontend directory %s not found; serving API only", *frontend)
	}

	log.Printf("listening on %s", *addr)
	if err := http.ListenAndServe(*addr, mux); err != nil {
		log.Fatal(err)
	}
}
